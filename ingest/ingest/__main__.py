"""Entry point: python -m ingest <command>

Commands map one-to-one onto the scheduled workflows in .github/workflows/."""

import argparse


def main() -> None:
    parser = argparse.ArgumentParser(prog="ingest")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("fts", help="Find a Tender (3-hourly)")
    sub.add_parser("pcs", help="Public Contracts Scotland (daily)")
    sub.add_parser("sell2wales", help="Sell2Wales (daily)")
    sub.add_parser("planning", help="planning.data.gov.uk (daily)")
    cf = sub.add_parser("cf-backfill", help="Contracts Finder backfill (manual)")
    cf.add_argument("--from", dest="from_date", default=None,
                    help="YYYY-MM-DD start of backfill window")
    sub.add_parser("derive", help="Framework expiry alerts + merge proposals (nightly)")
    sub.add_parser("digest", help="Weekly digest emails (weekdays 07:00)")

    args = parser.parse_args()

    if args.command == "fts":
        from .sources import fts
        fts.run()
    elif args.command == "pcs":
        from .sources import pcs
        pcs.run()
    elif args.command == "sell2wales":
        from .sources import sell2wales
        sell2wales.run()
    elif args.command == "planning":
        from .sources import planning
        planning.run()
    elif args.command == "cf-backfill":
        from .sources import contracts_finder
        contracts_finder.run(args.from_date)
    elif args.command == "derive":
        from .derive import frameworks
        frameworks.run()
    elif args.command == "digest":
        from . import digest
        digest.run()


if __name__ == "__main__":
    main()
