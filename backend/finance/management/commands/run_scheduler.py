import json
import logging
from time import sleep
from django.core.management.base import BaseCommand
from django.utils import timezone
from finance import jobs
from finance.delivery import drain
from finance.models import SchedulerHealth


def heartbeat(name, healthy):
    SchedulerHealth.objects.update_or_create(name=name, defaults={"heartbeat": timezone.now(), "healthy": healthy})


class Command(BaseCommand):
    help = "Run one scheduler per installation. Catch up on startup and retry interrupted slots."

    def handle(self, *args, **kwargs):
        completed = {}
        while True:
            now = timezone.localtime()
            for kind, slot in [
                ("recurring", now.date()),
                ("report", (now.year, now.month)),
                ("alert", (now.date(), now.hour // 6)),
            ]:
                try:
                    if completed.get(kind) == slot:
                        heartbeat(kind, True)
                        continue
                    if kind == "recurring":
                        result = jobs.recurring()
                        self.stdout.write(json.dumps(result))
                        if result["dueTemplates"]:
                            continue
                    else:
                        after = None
                        while True:
                            result = jobs.events(kind, after=after)
                            after = result["next"]
                            if not after:
                                break
                    heartbeat(kind, True)
                    completed[kind] = slot
                except Exception as exc:
                    try:
                        heartbeat(kind, False)
                    except Exception:
                        logging.error("Scheduler heartbeat could not be saved")
                    logging.error(
                        "Scheduled %s failed (%s); retrying next minute",
                        kind,
                        type(exc).__name__,
                    )
            try:
                drain()
                heartbeat("delivery", True)
            except Exception as exc:
                try:
                    heartbeat("delivery", False)
                except Exception:
                    logging.error("Delivery heartbeat could not be saved")
                logging.error("Delivery queue unavailable (%s)", type(exc).__name__)
            sleep(60)
