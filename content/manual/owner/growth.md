---
title: Growth funnel and campaign links
audience: owner
last_reviewed: 2026-12-08
order: 21
---

# Growth funnel and campaign links

The growth funnel is first-party and zero-cost: it records the public page path and campaign labels only — no IP addresses, session ids or personal data.

## Making tracked links

Use **Reports → Business insight → Campaign link builder** to create a link for a post, advert, flyer or partner page. Set the landing page, source (for example `tiktok`), medium (for example `paid post`), campaign (for example `exam-season-2026`), and optionally the content variant and intake service track. Copy the link and share it.

When a visitor opens the link, the labels are remembered in their browser for 30 days — even if they first land on the home page, **How it works**, or the frequently asked questions page and only later start a brief. The labels are stored on the submitted brief, so revenue can be traced back to the campaign.

Agent referral links (`/r/CODE`) continue to work as before and are also counted as referral clicks in the funnel.

## Reading the funnel

**Reports → Business insight → Growth funnel** shows, for the selected dates:

- **Landing views → intake views** (home page views reaching intake)
- **Intake views → briefs submitted**
- **Briefs → accepted quotes → paid jobs**, with revenue
- The same steps **by source** and **by week**

Use the CSV button in the panel header for the underlying numbers. The separate **Sources** report below it still breaks briefs and revenue down by the source and campaign stored on each brief.

## Search basics

Public pages are listed in `sitemap.xml`, and `robots.txt` allows the public site while keeping staff areas, dashboards and application programming interfaces out of search results. Set the environment variable `NEXT_PUBLIC_SITE_URL` to your production domain if it is not `https://gemini-nexus.com`, then redeploy so the sitemap, robots file and social sharing metadata use the right domain.
