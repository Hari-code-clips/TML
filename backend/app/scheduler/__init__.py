"""APScheduler wiring for proactive autonomous agents and supervisor watcher.

Startup:
    scheduler = build_scheduler()
    scheduler.start()

Shutdown:
    scheduler.shutdown(wait=False)

All proactive agents run on their documented cron expressions.
The supervisor watcher runs every 60 seconds.
The policy tuner runs hourly.
"""

from __future__ import annotations

import structlog
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.interval import IntervalTrigger

_log = structlog.get_logger(__name__)

# Module-level scheduler singleton
_scheduler: AsyncIOScheduler | None = None


def get_scheduler() -> AsyncIOScheduler | None:
    """Return the current scheduler singleton, or None if not yet started."""
    return _scheduler


def build_scheduler() -> AsyncIOScheduler:
    """Build and configure the APScheduler AsyncIOScheduler.

    Adds jobs for:
      - LeadNurtureAgent       */30 * * * *
      - ServicePredictiveAgent 0 3 * * *
      - WarrantyWatchAgent     0 4 * * 1
      - Supervisor watcher     every 60 seconds
      - Policy tuner           every 3600 seconds (hourly)
    """
    global _scheduler

    sched = AsyncIOScheduler()

    # --- Proactive agents ---
    from app.agents.proactive.lead_nurture import LeadNurtureAgent
    from app.agents.proactive.service_predictive import ServicePredictiveAgent
    from app.agents.proactive.warranty_watch import WarrantyWatchAgent

    lead_agent = LeadNurtureAgent()
    svc_agent = ServicePredictiveAgent()
    warranty_agent = WarrantyWatchAgent()

    sched.add_job(
        lead_agent.run_once,
        trigger=CronTrigger.from_crontab("*/30 * * * *"),
        id="lead_nurture",
        name="Lead Nurture Agent",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=300,
    )

    sched.add_job(
        svc_agent.run_once,
        trigger=CronTrigger.from_crontab("0 3 * * *"),
        id="service_predictive",
        name="Service Predictive Agent",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=600,
    )

    sched.add_job(
        warranty_agent.run_once,
        trigger=CronTrigger.from_crontab("0 4 * * 1"),
        id="warranty_watch",
        name="Warranty Watch Agent",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=600,
    )

    # Phase D proactive agents
    from app.agents.proactive.first_drive import FirstDriveProactiveAgent
    from app.agents.proactive.recall_watch import RecallWatchProactiveAgent

    first_drive_agent = FirstDriveProactiveAgent()
    recall_watch_agent = RecallWatchProactiveAgent()

    sched.add_job(
        first_drive_agent.run_once,
        trigger=CronTrigger.from_crontab("0 10 * * *"),
        id="first_drive_proactive",
        name="First Drive Check-in Agent",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=600,
    )

    sched.add_job(
        recall_watch_agent.run_once,
        trigger=CronTrigger.from_crontab("0 6 * * *"),
        id="recall_watch_proactive",
        name="Recall Watch Agent",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=600,
    )

    # --- Supervisor watcher (every 60s) ---
    from app.supervisor.watcher import SupervisorWatcher
    watcher = SupervisorWatcher()
    sched.add_job(
        watcher.run_once,
        trigger=IntervalTrigger(seconds=60),
        id="supervisor_watcher",
        name="Supervisor Watcher",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=30,
    )

    # --- Policy tuner (hourly) ---
    from app.supervisor.policy_tuner import PolicyTuner
    tuner = PolicyTuner()
    sched.add_job(
        tuner.run_once,
        trigger=IntervalTrigger(seconds=3600),
        id="policy_tuner",
        name="Policy Tuner",
        max_instances=1,
        coalesce=True,
        misfire_grace_time=300,
    )

    _scheduler = sched
    _log.info(
        "scheduler.built",
        jobs=[j.id for j in sched.get_jobs()],
    )
    return sched


# Registry of proactive agents for on-demand run via admin API
_PROACTIVE_AGENTS: dict[str, type] | None = None


def get_proactive_agent(name: str):
    """Return an instantiated proactive agent by name, or None."""
    global _PROACTIVE_AGENTS
    if _PROACTIVE_AGENTS is None:
        from app.agents.proactive.lead_nurture import LeadNurtureAgent
        from app.agents.proactive.service_predictive import ServicePredictiveAgent
        from app.agents.proactive.warranty_watch import WarrantyWatchAgent
        from app.agents.proactive.first_drive import FirstDriveProactiveAgent
        from app.agents.proactive.recall_watch import RecallWatchProactiveAgent
        _PROACTIVE_AGENTS = {
            "lead_nurture": LeadNurtureAgent,
            "service_predictive": ServicePredictiveAgent,
            "warranty_watch": WarrantyWatchAgent,
            "first_drive_proactive": FirstDriveProactiveAgent,
            "recall_watch_proactive": RecallWatchProactiveAgent,
        }
    cls = _PROACTIVE_AGENTS.get(name)
    return cls() if cls else None
