"""Read a bounded gateway log window on stdin and report the API 5xx rate."""
import argparse
import re
import sys

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--minimum-requests", type=int, default=10)
parser.add_argument("--maximum-error-rate", type=float, default=0.05)
args = parser.parse_args()

requests = failures = 0
for line in sys.stdin:
    match = re.search(r"(?:^|\s)(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) /api/v1/\S* (\d{3}) ", line)
    if match:
        requests += 1
        failures += int(match[1]) >= 500
rate = failures / requests if requests else 0
print(f"API requests={requests} failures={failures} error_rate={rate:.2%}")
sys.exit(int(requests >= args.minimum_requests and rate > args.maximum_error_rate))
