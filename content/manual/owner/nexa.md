---
title: Nexa answers and learning queue
audience: owner
last_reviewed: 2026-12-08
order: 20
---

# Nexa answers and learning queue

Nexa is **retrieval-first**. For a factual question it searches the approved knowledge base first (full-text and trigram candidates, then keyword, synonym, typo, entity and intent scoring). A strong match is answered with the approved reply. A weaker match may be rephrased by a free-tier model only from the top approved answers; if that answer introduces unsupported amounts, links or contact details it is discarded. Low-confidence questions are not guessed.

## Unanswered questions

When Nexa cannot answer confidently, the question is stored **redacted and grouped** under Settings → Chatbot. Vary the wording and the questions still group together when they normalize to the same key. Ticket numbers, phone numbers, email addresses and handles are replaced before storage.

Each pending group shows its hit count and, where the intent is clear, a **suggested draft**. Suggested drafts are never published automatically:

1. Choose **Add answer**, edit the question, keywords and draft until it is accurate.
2. Choose **Save chatbot**. Only then is the miss marked approved.
3. Choose **Dismiss** to mark a group rejected. The grouped hit count is kept rather than deleted.

## Feedback

Clients can mark a Nexa answer helpful or not helpful in the widget. The question, answer, rating and retrieval confidence are stored redacted in the feedback log for review. Feedback never edits the knowledge base by itself.

## Checking the behaviour

The deterministic evaluation set covers pricing, payment, tracking, deadline, file, essay-boundary and unrelated questions, plus redaction/grouping and grounded-answer validation. Run:

```bash
npm run test:nexa
```

The live intake agent also has a `search_knowledge_base` tool, so follow-up questions in a conversation search the approved answers instead of relying on the model’s memory.
