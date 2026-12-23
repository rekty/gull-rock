[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

# Gull Rock — Rule Game

Gull Rock is a tiny fictional island town with five residents, four town meters and one rule-maker: you. Post one rule for the week. The five residents react, the meters move, and one unexpected side effect lands on the front page of *The Gull Rock Gazette*. Keep the rule, change it, or repeal it for the next week. Play six weeks, then start a new season.

Built for [Pollinations quest #24033](https://github.com/pollinations/pollinations/issues/24033).

## Live

https://rekty.github.io/gull-rock/

## How it works

- **Residents:** Maren (lighthouse keeper), Odo (fisher), Pim (cook at the inn), Sefa (schoolteacher) and Bryn (ferry pilot). Their moods (happy, calm, worried, angry) change each week.
- **Town pulse:** four meters — Trust, Larder, Calm and Spark — start at 5/10 and move by the weekly changes the story model returns (bounded to -3..+3 per week).
- **One rule a week:** write a rule or pick a starter idea. `openai/gpt-5.4-nano` on Pollinations (a quest-credit model, not paid-only) returns a newspaper headline, one unexpected side effect, a reaction from each resident and the meter changes as JSON.
- **Keep, change or repeal:** a rule stays in force every week until the player changes or repeals it. Each week builds on the recent headlines and current meter values.
- **Season:** after week 6 the game shows the final pulse and offers a new season. Nothing is stored: no account, rule or reaction is saved by the app.
- **Sign-in:** visitors use the [Pollinations Connect](https://github.com/pollinations/pollinations/blob/main/BRING_YOUR_OWN_POLLEN.md) drop-in (`@pollinations/ui` `connect.js`) and pay from their own balance. The app never asks for or stores an API key.

## Run locally

Static files. Serve the folder:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Files

```
index.html   layout, forms, meters, gazette
app.js       game state, prompt, JSON parsing, week loop
style.css    coastal layout and responsive styles
```
