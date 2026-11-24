using System;
using System.Diagnostics;
using System.IO;
using System.Text;

namespace IronBrew2Deobfuscator;

internal sealed class ExternalDecompiler
{
    private readonly string? _unluacJar;
    private readonly string _javaPath;

    private ExternalDecompiler(string? unluacJar, string javaPath)
    {
        _unluacJar = unluacJar;
        _javaPath = javaPath;
    }

    public static ExternalDecompiler Create()
    {
        var jar = FindUnluacJar();
        var java = Environment.GetEnvironmentVariable("JAVA_EXE");
        if (string.IsNullOrWhiteSpace(java))
            java = "java";

        return new ExternalDecompiler(jar, java);
    }

    public DecompileResult Decompile(string luacPath, string outputPath, bool raw = false)
    {
        if (_unluacJar == null)
            return DecompileResult.Failed("unluac.jar was not found. Expected tools\\unluac.jar next to the deobfuscator project.");

        var process = new Process
        {
            StartInfo =
            {
                FileName = _javaPath,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            }
        };

        process.StartInfo.ArgumentList.Add("-Xmx256m");
        process.StartInfo.ArgumentList.Add("-XX:+UseSerialGC");
        process.StartInfo.ArgumentList.Add("-XX:ReservedCodeCacheSize=64m");
        process.StartInfo.ArgumentList.Add("-XX:CompressedClassSpaceSize=64m");
        process.StartInfo.ArgumentList.Add("-XX:MaxMetaspaceSize=128m");
        process.StartInfo.ArgumentList.Add("-jar");
        process.StartInfo.ArgumentList.Add(_unluacJar);
        process.StartInfo.ArgumentList.Add(luacPath);

        var stdout = new StringBuilder();
        var stderr = new StringBuilder();
        process.OutputDataReceived += (_, e) =>
        {
            if (e.Data != null)
                stdout.AppendLine(e.Data);
        };
        process.ErrorDataReceived += (_, e) =>
        {
            if (e.Data != null)
                stderr.AppendLine(e.Data);
        };

        try
        {
            process.Start();
        }
        catch (Exception ex) when (ex is System.ComponentModel.Win32Exception || ex is InvalidOperationException)
        {
            return DecompileResult.Failed("Unable to start Java/unluac.");
        }
        process.BeginOutputReadLine();
        process.BeginErrorReadLine();
        process.WaitForExit();

        var source = stdout.ToString();
        if (source.Trim().Length == 0)
            return DecompileResult.Failed(stderr.ToString().Trim());

        File.WriteAllText(outputPath, raw ? source : SourcePostProcessor.Process(source),
            raw ? new UTF8Encoding(false) : Encoding.GetEncoding(28591));
        if (process.ExitCode != 0)
            return DecompileResult.PartialSuccess(stderr.ToString().Trim());
        return DecompileResult.Success();
    }

    private static string? FindUnluacJar()
    {
        var baseDir = AppContext.BaseDirectory;
        var candidates = new[]
        {
            Environment.GetEnvironmentVariable("UNLUAC_JAR") ?? string.Empty,
            Path.Combine(baseDir, "tools", "unluac.jar"),
            Path.Combine(baseDir, "..", "..", "..", "tools", "unluac.jar"),
            Path.Combine(baseDir, "..", "..", "..", "..", "tools", "unluac.jar"),
            Path.Combine(Directory.GetCurrentDirectory(), "tools", "unluac.jar")
        };

        foreach (var candidate in candidates)
        {
            if (string.IsNullOrWhiteSpace(candidate))
                continue;
            var path = Path.GetFullPath(candidate);
            if (File.Exists(path))
                return path;
        }

        return null;
    }
}

internal sealed class DecompileResult
{
    private DecompileResult(bool succeeded, bool partial, string message)
    {
        Succeeded = succeeded;
        Partial = partial;
        Message = message;
    }

    public bool Succeeded { get; }
    public bool Partial { get; }
    public string Message { get; }

    public static DecompileResult Success() => new(true, false, string.Empty);
    public static DecompileResult PartialSuccess(string message) => new(true, true, message);
    public static DecompileResult Failed(string message) => new(false, false, message);
}
