// Seeded role catalog — single source for SQL §22 inserts and the matrix comparison test.
// Generated from the same definitions used to build the §22 seed SQL; keep them in sync.

export type CapabilitySeed = { key: string; label: string; description: string; risk: 'low' | 'medium' | 'high' | 'critical'; protected: boolean }
export type RoleSeed = { key: string; label: string; track: 'staff' | 'work' | 'community'; rank: number; system: boolean; description: string; active: boolean; defaultLanding: string; homeCards: string[] }
export type RoleCapabilitySeed = { role: string; capability: string; scope: string; constraints: Record<string, unknown> }

export const CAPABILITY_SEED: CapabilitySeed[] = [
  {
    "key": "tickets.view",
    "label": "View tickets",
    "description": "See ticket lists and details within scope.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "tickets.update",
    "label": "Update tickets",
    "description": "Change status, deadlines and handoff fields.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "tickets.assign",
    "label": "Assign tickets",
    "description": "Assign or reassign tickets to people.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "tickets.quote",
    "label": "Build quotes",
    "description": "Create or change ticket quotes and prices.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "tickets.notes",
    "label": "Internal notes",
    "description": "Write internal-only notes on tickets.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "tickets.attachments",
    "label": "Manage attachments",
    "description": "Add or remove ticket attachments.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "clients.view",
    "label": "View clients",
    "description": "See client list and ticket history (coded).",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "clients.reveal",
    "label": "Reveal contact details",
    "description": "See full client contact details (logged).",
    "risk": "high",
    "protected": false
  },
  {
    "key": "clients.delete_data",
    "label": "Delete client data",
    "description": "Erase a client's personal details and brief text.",
    "risk": "critical",
    "protected": true
  },
  {
    "key": "specialists.view",
    "label": "View specialists",
    "description": "See specialist workload and performance.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "reports.view",
    "label": "View reports",
    "description": "Revenue, pipeline and headline KPIs.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "reports.sources",
    "label": "Source attribution reports",
    "description": "Briefs and revenue by source/campaign.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "reports.margin",
    "label": "Margin reports",
    "description": "Per-ticket, lane and specialist margin.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "ratings.view",
    "label": "View ratings",
    "description": "Client satisfaction averages and comments.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "exports.run",
    "label": "Run exports",
    "description": "Download CSV/JSON exports of business data.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "users.export",
    "label": "Export user accounts",
    "description": "Download the staff accounts export.",
    "risk": "critical",
    "protected": true
  },
  {
    "key": "users.manage",
    "label": "Manage users",
    "description": "Create, approve and edit user accounts.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "applications.review",
    "label": "Review applications",
    "description": "Approve, reject or ask applicants for more information.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "audit.view",
    "label": "View audit log",
    "description": "Read the security audit trail.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "settings.pricing",
    "label": "Pricing settings",
    "description": "Lane rates, level/deadline multipliers, citation fee.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "settings.notifications",
    "label": "Notification settings",
    "description": "Alert toggles, recipients and webhooks.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "settings.retention",
    "label": "Retention settings",
    "description": "How long closed-ticket personal data is kept.",
    "risk": "critical",
    "protected": true
  },
  {
    "key": "settings.commission_global",
    "label": "Global commission rate",
    "description": "The default commission percentage for everyone.",
    "risk": "critical",
    "protected": true
  },
  {
    "key": "settings.roles",
    "label": "Roles and policies",
    "description": "Edit roles, capabilities and promotion rules.",
    "risk": "critical",
    "protected": true
  },
  {
    "key": "money.payments",
    "label": "Record payments",
    "description": "Record client payments on tickets.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "money.receipts",
    "label": "Download receipts",
    "description": "Issue PDF receipts for paid tickets.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "money.refunds",
    "label": "Refunds and disputes",
    "description": "Mark tickets refunded/disputed within limits.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "money.payouts",
    "label": "Agent commission payouts",
    "description": "MoMo payout batch for agent commissions.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "money.specialist_payouts",
    "label": "Specialist fee payouts",
    "description": "Settle specialist fees.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "money.revenue_view",
    "label": "Revenue figures",
    "description": "See revenue totals in reports and copilot.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "inbox.view",
    "label": "View inboxes",
    "description": "Feedback queue and live chat oversight.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "chat.reply",
    "label": "Reply in live chat",
    "description": "Send client-facing chat replies (staff surfaces).",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "announcements.post",
    "label": "Post announcements",
    "description": "Publish announcements to staff/agents.",
    "risk": "medium",
    "protected": false
  },
  {
    "key": "ai.copilot",
    "label": "Use the copilot",
    "description": "Ask the read-only admin copilot questions.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "ai.intake_config",
    "label": "AI intake configuration",
    "description": "Change intake agent prompt behaviour settings.",
    "risk": "high",
    "protected": false
  },
  {
    "key": "ai.keys",
    "label": "AI API keys",
    "description": "Add, rotate or remove provider API keys.",
    "risk": "critical",
    "protected": true
  },
  {
    "key": "ai.kill_switch",
    "label": "AI kill switch",
    "description": "Pause or resume all AI agents.",
    "risk": "critical",
    "protected": true
  },
  {
    "key": "ai.runs_view",
    "label": "View agent runs",
    "description": "Agent run log, usage and cost.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "referrals.view",
    "label": "View own referrals",
    "description": "Own link clicks, briefs and paid jobs.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "earnings.view",
    "label": "View own earnings",
    "description": "Own commission and payout history.",
    "risk": "low",
    "protected": false
  },
  {
    "key": "data.delete",
    "label": "Permanent data deletion",
    "description": "Permanently delete records.",
    "risk": "critical",
    "protected": true
  }
]

export const ROLE_SEED: RoleSeed[] = [
  {
    "key": "owner",
    "label": "Owner",
    "track": "staff",
    "rank": 100,
    "system": true,
    "description": "Full control of the platform, including critical capabilities.",
    "active": true,
    "defaultLanding": "Overview",
    "homeCards": [
      "kpis",
      "alerts",
      "digest"
    ]
  },
  {
    "key": "admin",
    "label": "Admin",
    "track": "staff",
    "rank": 80,
    "system": true,
    "description": "Everything except critical capabilities.",
    "active": true,
    "defaultLanding": "Overview",
    "homeCards": [
      "kpis",
      "alerts",
      "digest"
    ]
  },
  {
    "key": "lane_lead_academic",
    "label": "Lane Lead \u2014 Academic",
    "track": "staff",
    "rank": 60,
    "system": true,
    "description": "Admin within the Academic lane. No margin data; quote drafts need approval.",
    "active": true,
    "defaultLanding": "Tickets",
    "homeCards": [
      "tickets",
      "alerts"
    ]
  },
  {
    "key": "lane_lead_media",
    "label": "Lane Lead \u2014 Media",
    "track": "staff",
    "rank": 60,
    "system": true,
    "description": "Admin within the Media lane. No margin data; quote drafts need approval.",
    "active": true,
    "defaultLanding": "Tickets",
    "homeCards": [
      "tickets",
      "alerts"
    ]
  },
  {
    "key": "lane_lead_technical",
    "label": "Lane Lead \u2014 Technical",
    "track": "staff",
    "rank": 60,
    "system": true,
    "description": "Admin within the Technical lane. No margin data; quote drafts need approval.",
    "active": true,
    "defaultLanding": "Tickets",
    "homeCards": [
      "tickets",
      "alerts"
    ]
  },
  {
    "key": "finance",
    "label": "Finance",
    "track": "staff",
    "rank": 40,
    "system": false,
    "description": "Payments, refunds within limits, payouts, receipts and revenue reports. No brief text or client contact.",
    "active": false,
    "defaultLanding": "Reports",
    "homeCards": [
      "revenue",
      "payouts"
    ]
  },
  {
    "key": "support",
    "label": "Support",
    "track": "staff",
    "rank": 30,
    "system": false,
    "description": "Chats, ticket status views, canned replies and FAQ gaps. No money, no exports.",
    "active": false,
    "defaultLanding": "Inboxes",
    "homeCards": [
      "inboxes"
    ]
  },
  {
    "key": "marketing",
    "label": "Marketing",
    "track": "staff",
    "rank": 30,
    "system": false,
    "description": "Sources, attribution and anonymised stats. No client data.",
    "active": false,
    "defaultLanding": "Reports",
    "homeCards": [
      "sources"
    ]
  },
  {
    "key": "auditor",
    "label": "Auditor",
    "track": "staff",
    "rank": 30,
    "system": false,
    "description": "Read-only audit log and reports. Always time-boxed.",
    "active": false,
    "defaultLanding": "Audit log",
    "homeCards": [
      "audit"
    ]
  },
  {
    "key": "specialist",
    "label": "Specialist",
    "track": "work",
    "rank": 50,
    "system": true,
    "description": "Assigned tickets only, with a limited fee view.",
    "active": true,
    "defaultLanding": "My tickets",
    "homeCards": [
      "tickets",
      "digest"
    ]
  },
  {
    "key": "trainee_specialist",
    "label": "Trainee specialist",
    "track": "work",
    "rank": 20,
    "system": false,
    "description": "Assigned simple tickets under review. Template role.",
    "active": false,
    "defaultLanding": "My tickets",
    "homeCards": [
      "tickets"
    ]
  },
  {
    "key": "referrer",
    "label": "Referrer",
    "track": "community",
    "rank": 40,
    "system": true,
    "description": "Own referral link, clicks, briefs, earnings and share kit.",
    "active": true,
    "defaultLanding": "Overview",
    "homeCards": [
      "referrals",
      "earnings"
    ]
  },
  {
    "key": "community_admin",
    "label": "Community Admin",
    "track": "community",
    "rank": 70,
    "system": true,
    "description": "Earned role: helps run the referral community. No client contact, money, exports, pricing or settings.",
    "active": false,
    "defaultLanding": "Overview",
    "homeCards": [
      "referrals",
      "leaderboard"
    ]
  }
]

export const ROLE_CAPABILITY_SEED: RoleCapabilitySeed[] = [
  {
    "role": "owner",
    "capability": "tickets.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "tickets.update",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "tickets.assign",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "tickets.quote",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "tickets.notes",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "tickets.attachments",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "clients.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "clients.reveal",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "clients.delete_data",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "specialists.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "reports.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "reports.sources",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "reports.margin",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "ratings.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "exports.run",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "users.export",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "users.manage",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "applications.review",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "audit.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "settings.pricing",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "settings.notifications",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "settings.retention",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "settings.commission_global",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "settings.roles",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "money.payments",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "money.receipts",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "money.refunds",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "money.payouts",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "money.specialist_payouts",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "money.revenue_view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "inbox.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "chat.reply",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "announcements.post",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "ai.copilot",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "ai.intake_config",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "ai.keys",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "ai.kill_switch",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "ai.runs_view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "referrals.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "earnings.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "owner",
    "capability": "data.delete",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "tickets.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "tickets.update",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "tickets.assign",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "tickets.quote",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "tickets.notes",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "tickets.attachments",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "clients.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "clients.reveal",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "specialists.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "reports.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "reports.sources",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "reports.margin",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "ratings.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "exports.run",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "users.manage",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "applications.review",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "audit.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "settings.pricing",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "settings.notifications",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "money.payments",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "money.receipts",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "money.refunds",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "money.payouts",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "money.specialist_payouts",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "money.revenue_view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "inbox.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "chat.reply",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "announcements.post",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "ai.copilot",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "ai.intake_config",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "ai.runs_view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "referrals.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "admin",
    "capability": "earnings.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "lane_lead_academic",
    "capability": "tickets.view",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "tickets.update",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "tickets.assign",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "tickets.quote",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "tickets.notes",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "tickets.attachments",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "clients.view",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "specialists.view",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "reports.view",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "ratings.view",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "inbox.view",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "chat.reply",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "announcements.post",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "ai.copilot",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "referrals.view",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_academic",
    "capability": "earnings.view",
    "scope": "lane",
    "constraints": {
      "lane": "academic"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "tickets.view",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "tickets.update",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "tickets.assign",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "tickets.quote",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "tickets.notes",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "tickets.attachments",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "clients.view",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "specialists.view",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "reports.view",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "ratings.view",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "inbox.view",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "chat.reply",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "announcements.post",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "ai.copilot",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "referrals.view",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_media",
    "capability": "earnings.view",
    "scope": "lane",
    "constraints": {
      "lane": "media"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "tickets.view",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "tickets.update",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "tickets.assign",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "tickets.quote",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "tickets.notes",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "tickets.attachments",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "clients.view",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "specialists.view",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "reports.view",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "ratings.view",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "inbox.view",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "chat.reply",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "announcements.post",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "ai.copilot",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "referrals.view",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "lane_lead_technical",
    "capability": "earnings.view",
    "scope": "lane",
    "constraints": {
      "lane": "systems"
    }
  },
  {
    "role": "finance",
    "capability": "money.payments",
    "scope": "all",
    "constraints": {
      "refundLimitGhs": 500
    }
  },
  {
    "role": "finance",
    "capability": "money.receipts",
    "scope": "all",
    "constraints": {
      "refundLimitGhs": 500
    }
  },
  {
    "role": "finance",
    "capability": "money.payouts",
    "scope": "all",
    "constraints": {
      "refundLimitGhs": 500
    }
  },
  {
    "role": "finance",
    "capability": "money.specialist_payouts",
    "scope": "all",
    "constraints": {
      "refundLimitGhs": 500
    }
  },
  {
    "role": "finance",
    "capability": "reports.view",
    "scope": "all",
    "constraints": {
      "refundLimitGhs": 500
    }
  },
  {
    "role": "finance",
    "capability": "money.revenue_view",
    "scope": "all",
    "constraints": {
      "refundLimitGhs": 500
    }
  },
  {
    "role": "finance",
    "capability": "ai.copilot",
    "scope": "all",
    "constraints": {
      "refundLimitGhs": 500
    }
  },
  {
    "role": "finance",
    "capability": "money.refunds",
    "scope": "all",
    "constraints": {
      "refundLimitGhs": 500
    }
  },
  {
    "role": "support",
    "capability": "inbox.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "support",
    "capability": "chat.reply",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "support",
    "capability": "tickets.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "support",
    "capability": "ai.copilot",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "support",
    "capability": "ai.runs_view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "marketing",
    "capability": "reports.sources",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "marketing",
    "capability": "reports.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "marketing",
    "capability": "ai.copilot",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "auditor",
    "capability": "audit.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "auditor",
    "capability": "reports.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "auditor",
    "capability": "ratings.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "specialist",
    "capability": "tickets.view",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "specialist",
    "capability": "tickets.update",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "specialist",
    "capability": "tickets.notes",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "specialist",
    "capability": "tickets.attachments",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "specialist",
    "capability": "ai.copilot",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "specialist",
    "capability": "referrals.view",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "specialist",
    "capability": "earnings.view",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "trainee_specialist",
    "capability": "tickets.view",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "trainee_specialist",
    "capability": "tickets.update",
    "scope": "assigned",
    "constraints": {}
  },
  {
    "role": "referrer",
    "capability": "referrals.view",
    "scope": "own",
    "constraints": {}
  },
  {
    "role": "referrer",
    "capability": "earnings.view",
    "scope": "own",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "inbox.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "chat.reply",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "tickets.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "applications.review",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "announcements.post",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "ai.copilot",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "referrals.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "earnings.view",
    "scope": "all",
    "constraints": {}
  },
  {
    "role": "community_admin",
    "capability": "specialists.view",
    "scope": "all",
    "constraints": {}
  }
]

/** Legacy coarse capability (lib/authz) → granular keys (any-of). */
export const LEGACY_CAP_MAP: Record<string, string[]> = {
  manage_tickets: ['tickets.view', 'tickets.update', 'tickets.assign', 'tickets.quote', 'tickets.notes', 'tickets.attachments'],
  view_all_tickets: ['tickets.view'],
  view_assigned_tickets: ['tickets.view'],
  update_assigned_ticket: ['tickets.update'],
  assign_tickets: ['tickets.assign'],
  record_payments: ['money.payments', 'money.receipts'],
  view_clients: ['clients.view', 'inbox.view'],
  reveal_contacts: ['clients.reveal'],
  view_specialists: ['specialists.view'],
  view_reports: ['reports.view', 'reports.sources', 'reports.margin', 'ratings.view', 'money.revenue_view'],
  view_exports: ['exports.run'],
  view_audit: ['audit.view'],
  manage_settings: ['settings.pricing', 'settings.notifications', 'settings.commission_global', 'settings.retention', 'ai.intake_config'],
  manage_users: ['users.manage', 'applications.review'],
  delete_data: ['data.delete'],
  export_users: ['users.export'],
}

/**
 * Granular permissions already reachable day one through routes that did not
 * use the coarse lib/authz matrix (portal modes, copilot, payouts, chat,
 * AI-key/kill-switch owner routes). Included only so the Stage 1 matrix
 * comparison measures real access drift instead of cataloguing artefacts.
 */
export const LEGACY_GRANULAR_EXTRAS: Record<string, string[]> = {
  owner: ['ai.copilot', 'ai.keys', 'ai.kill_switch', 'ai.runs_view', 'announcements.post', 'chat.reply', 'clients.delete_data', 'earnings.view', 'money.payouts', 'money.refunds', 'money.specialist_payouts', 'referrals.view', 'settings.roles'],
  admin: ['ai.copilot', 'ai.runs_view', 'announcements.post', 'chat.reply', 'clients.delete_data', 'earnings.view', 'money.payouts', 'money.refunds', 'money.specialist_payouts', 'referrals.view'],
  specialist: ['ai.copilot', 'earnings.view', 'referrals.view', 'tickets.attachments', 'tickets.notes'],
  agent: ['earnings.view', 'referrals.view'],
}

/** Intentional day-one differences (new matrix vs legacy matrix). */
export const INTENTIONAL_DIFFS: { role: string; capability: string; reason: string }[] = [
  { role: 'admin', capability: 'settings.retention', reason: 'Retention is critical (Owner-only) under the new invariants; legacy Admin held it via manage_settings.' },
  { role: 'admin', capability: 'settings.commission_global', reason: 'Global commission rate is critical (Owner-only); per-person rates stay Admin-set within caps.' },
  { role: 'admin', capability: 'clients.delete_data', reason: 'Client data deletion is critical (Owner-only); legacy Admin held it via manage_tickets.' },
  { role: 'admin', capability: 'ai.keys', reason: 'AI keys were already owner-only in practice; granular key makes it explicit.' },
  { role: 'admin', capability: 'ai.kill_switch', reason: 'Kill switch is critical (Owner-only); granular key makes it explicit.' },
  { role: 'admin', capability: 'settings.roles', reason: 'Role/policy editing is new and Owner-only by invariant.' },
]
