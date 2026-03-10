#!/bin/sh
# pre-commit-ai-review
# AI-powered code review hook
#
# To skip review for a single commit:
#   SKIP_AI_REVIEW=1 git commit -m "your message"
#
npx pre-commit-ai-review run
