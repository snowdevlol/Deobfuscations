using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;

const long MaxInputBytes = 4 * 1024 * 1024;
const long MaxOutputBytes = 32 * 1024 * 1024;
const int ProcessTimeoutSeconds = 90;
const int DefaultPort = 10000;

var builder = WebApplication.CreateBuilder(args);
var port = int.TryParse(Environment.GetEnvironmentVariable("PORT"), out var configuredPort)
    && configuredPort is > 0 and <= 65535
    ? configuredPort
    : DefaultPort;

builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = MaxInputBytes);

var app = builder.Build();
var processingGate = new SemaphoreSlim(1, 1);

app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/healthz", () => Results.Ok(new { status = "ok" }));

app.MapPost("/api/deobfuscate", async (HttpRequest request, HttpContext context) =>
{
    context.Response.Headers.CacheControl = "no-store";

    var expectedKey = app.Configuration["MOONSEC_API_KEY"];
    if (string.IsNullOrWhiteSpace(expectedKey))
    {
        return Results.Problem(
            title: "مفتاح API غير مضبوط على الخادم.",
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }

    var suppliedKey = request.Headers["X-API-Key"].ToString();
    if (!MatchesSecret(expectedKey, suppliedKey))
        return Results.Unauthorized();

    var mode = request.Query["mode"].ToString().ToLowerInvariant();
    if (mode is not ("dis" or "dev"))
    {
        return Results.BadRequest(new
        {
            error = "قيمة mode يجب أن تكون dis أو dev."
        });
    }

    if (request.ContentLength is > MaxInputBytes)
        return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);

    if (!await processingGate.WaitAsync(0, context.RequestAborted))
    {
        return Results.Problem(
            title: "هناك ملف آخر قيد المعالجة. حاول بعد قليل.",
            statusCode: StatusCodes.Status429TooManyRequests);
    }

    string? workDirectory = null;
    try
    {
        var input = await ReadLimitedAsync(request.Body, MaxInputBytes, context.RequestAborted);
        if (input is null)
            return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
        if (input.Length == 0)
            return Results.BadRequest(new { error = "الملف المرسل فارغ." });

        var cliPath = Environment.GetEnvironmentVariable("MOONSEC_CLI_DLL")
            ?? "/app/cli/MoonsecDeobfuscator.dll";
        if (!File.Exists(cliPath))
        {
            app.Logger.LogError("MoonSec CLI assembly is missing at the configured path.");
            return Results.Problem(
                title: "تعذر تشغيل محرك MoonSec على الخادم.",
                statusCode: StatusCodes.Status500InternalServerError);
        }

        workDirectory = Path.Combine(Path.GetTempPath(), $"moonsec-{Guid.NewGuid():N}");
        Directory.CreateDirectory(workDirectory);

        var inputPath = Path.Combine(workDirectory, "input.lua");
        var outputName = mode == "dis" ? "output.txt" : "output.luac";
        var outputPath = Path.Combine(workDirectory, outputName);
        await File.WriteAllBytesAsync(inputPath, input, context.RequestAborted);

        var startInfo = new ProcessStartInfo("dotnet")
        {
            WorkingDirectory = workDirectory,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        startInfo.ArgumentList.Add(cliPath);
        startInfo.ArgumentList.Add(mode == "dis" ? "-dis" : "-dev");
        startInfo.ArgumentList.Add("-i");
        startInfo.ArgumentList.Add(inputPath);
        startInfo.ArgumentList.Add("-o");
        startInfo.ArgumentList.Add(outputPath);
        startInfo.Environment.Remove("MOONSEC_API_KEY");

        using var process = Process.Start(startInfo);
        if (process is null)
        {
            app.Logger.LogError("Failed to start the MoonSec CLI process.");
            return Results.Problem(
                title: "تعذر تشغيل محرك MoonSec على الخادم.",
                statusCode: StatusCodes.Status500InternalServerError);
        }

        var standardOutputTask = process.StandardOutput.ReadToEndAsync();
        var standardErrorTask = process.StandardError.ReadToEndAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(ProcessTimeoutSeconds));
        using var linkedCancellation = CancellationTokenSource.CreateLinkedTokenSource(
            context.RequestAborted,
            timeout.Token);

        try
        {
            await process.WaitForExitAsync(linkedCancellation.Token);
        }
        catch (OperationCanceledException)
        {
            if (!process.HasExited)
            {
                try
                {
                    process.Kill(entireProcessTree: true);
                }
                catch (InvalidOperationException)
                {
                    // The child process exited between the check and Kill.
                }
            }

            await process.WaitForExitAsync(CancellationToken.None);
            await Task.WhenAll(standardOutputTask, standardErrorTask);

            if (context.RequestAborted.IsCancellationRequested)
                throw;

            return Results.Problem(
                title: "انتهت مهلة معالجة الملف.",
                statusCode: StatusCodes.Status504GatewayTimeout);
        }

        await Task.WhenAll(standardOutputTask, standardErrorTask);
        if (process.ExitCode != 0)
        {
            app.Logger.LogWarning("MoonSec CLI exited with code {ExitCode}.", process.ExitCode);
            return Results.Problem(
                title: "لم يتمكن المحرك من معالجة الملف. تأكد أنه ملف MoonSec V3 مدعوم.",
                statusCode: StatusCodes.Status422UnprocessableEntity);
        }

        if (!File.Exists(outputPath))
        {
            app.Logger.LogWarning("MoonSec CLI exited successfully without producing an output file.");
            return Results.Problem(
                title: "لم ينتج المحرك ملفًا. تأكد أن الملف المدخل مدعوم.",
                statusCode: StatusCodes.Status422UnprocessableEntity);
        }

        var outputInfo = new FileInfo(outputPath);
        if (outputInfo.Length == 0 || outputInfo.Length > MaxOutputBytes)
        {
            return Results.Problem(
                title: "حجم الملف الناتج غير صالح أو تجاوز الحد المسموح.",
                statusCode: StatusCodes.Status422UnprocessableEntity);
        }

        var output = await File.ReadAllBytesAsync(outputPath, context.RequestAborted);
        var contentType = mode == "dis" ? "text/plain; charset=utf-8" : "application/octet-stream";
        var downloadName = mode == "dis" ? "moonsec-disassembly.txt" : "moonsec-bytecode.luac";
        return Results.File(output, contentType, downloadName);
    }
    catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
    {
        throw;
    }
    catch (Exception exception)
    {
        app.Logger.LogError(exception, "Unexpected error while processing a MoonSec upload.");
        return Results.Problem(
            title: "حدث خطأ أثناء معالجة الملف.",
            statusCode: StatusCodes.Status500InternalServerError);
    }
    finally
    {
        if (workDirectory is not null)
        {
            try
            {
                Directory.Delete(workDirectory, recursive: true);
            }
            catch (IOException)
            {
                app.Logger.LogWarning("Could not remove a temporary MoonSec work directory.");
            }
            catch (UnauthorizedAccessException)
            {
                app.Logger.LogWarning("Could not remove a temporary MoonSec work directory.");
            }
        }

        processingGate.Release();
    }
});

app.Run();

static bool MatchesSecret(string expected, string supplied)
{
    var expectedBytes = Encoding.UTF8.GetBytes(expected);
    var suppliedBytes = Encoding.UTF8.GetBytes(supplied);
    return expectedBytes.Length == suppliedBytes.Length
        && CryptographicOperations.FixedTimeEquals(expectedBytes, suppliedBytes);
}

static async Task<byte[]?> ReadLimitedAsync(
    Stream stream,
    long maximumBytes,
    CancellationToken cancellationToken)
{
    using var buffer = new MemoryStream();
    var chunk = new byte[64 * 1024];

    while (true)
    {
        var bytesRead = await stream.ReadAsync(chunk.AsMemory(), cancellationToken);
        if (bytesRead == 0)
            return buffer.ToArray();

        if (buffer.Length + bytesRead > maximumBytes)
            return null;

        await buffer.WriteAsync(chunk.AsMemory(0, bytesRead), cancellationToken);
    }
}
