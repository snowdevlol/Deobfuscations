import argparse
from .pipeline import convert_file

def main(argv=None):
    parser = argparse.ArgumentParser(description='Static ExFuscator partial-lift readability pass; never executes Lua.')
    parser.add_argument('input')
    parser.add_argument('-o', '--output', required=True)
    parser.add_argument('--report', nargs='?', const='', help='write a JSON stage report (default: <output>.report.json)')
    parser.add_argument('--from-raw', action='store_true', help='run the existing static cleanup profile before lift2src')
    args = parser.parse_args(argv)
    report_path = None
    if args.report is not None:
        report_path = args.report or args.output + '.report.json'
    try:
        report = convert_file(args.input, args.output, report_path, from_raw=args.from_raw)
    except (OSError, UnicodeError, ValueError) as exc:
        parser.error(f'input was not converted conservatively: {exc}')
    print(f"lift2src: wrote {args.output}; stages={','.join(report.get('stages', []))}; idempotent={report.get('idempotent', False)}")

if __name__ == '__main__':
    main()
