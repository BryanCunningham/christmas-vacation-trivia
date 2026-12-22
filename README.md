# Christmas Vacation Trivia

A training app for *National Lampoon's Christmas Vacation* (1989) trivia. Plain HTML, CSS and JavaScript, with no build step.

## Run it

```bash
node serve.js
```

Then open http://localhost:8765.

## What's in it

- **64 fact-checked questions** in four levels: Easy (14), Medium (25), Hard (10) and Obscure (15).
- **Pick your mix:** any combination of levels. A mixed round draws evenly from each level you pick.
- **Two modes:**
  - *Multiple choice:* four options, and the answer and a fact appear after you pick.
  - *Flashcards:* no options. Say the answer out loud, reveal it, then mark yourself right or wrong. This is closest to a real trivia night.
- **Review:** the results screen lists every miss with the right answer, and you can retry just those.
- **Weak spots:** the browser remembers which questions you got wrong last time you saw them, so you can drill only those.
- Keyboard shortcuts: 1–4 to answer, Enter for the next question.

## Questions

All questions are in `questions.js`. Each was checked on 2026-12-22 against Wikipedia (the film, the series, the sequel and the cast pages), Wikiquote, The Numbers and other film references. Anything that couldn't be confirmed was cut or reworded.
