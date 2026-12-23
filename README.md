# AEO Tracker for Strapi

Track how often AI models name your brand, and your competitors, when people ask them the questions your buyers ask. AEO stands for answer engine optimization.

It runs inside the Strapi 5 admin. You pay Anthropic, Google and OpenAI directly for the calls, with your own keys.

## How it works

1. **You save prompts**, such as "What is the best headless CMS?", and a list of brands.
2. **A run asks every prompt several times**, to Claude, Gemini and OpenAI. AI answers change each time, so one answer tells you little. Claude and OpenAI can search the web. Gemini can't here, for the reason below.
3. **Every answer is saved in your Strapi database**, in full, with the pages it cited.
4. **Each answer is checked for all of your brands at once.** This is plain text matching in code. It is free, and it gives the same result every time. A cited link to strapi.io counts as a citation, not as a mention.
5. **One small extra call per answer** goes to Claude Haiku. It reads whether each brand was described well, and lists other products that came up.
6. **The dashboard adds it all up**: the share of answers naming each brand, per AI model and prompt, over time, and the sites that get cited.

Names that are also ordinary words need care. "Sanity check", "payload size" and "contentful paint" don't count as brands, and you can edit those rules for each brand.

## Install it

You need Strapi 5.67 or newer and Node 22 or newer. To try it on another computer, make a new app there first with `npx create-strapi@latest`.

In your Strapi project folder, run:

```bash
npm install strapi-plugin-aeo-tracker
```

Add this to `config/plugins.ts`, inside the object it returns:

```ts
'aeo-tracker': {
  enabled: true,
  config: {
    demo: env.bool('AEO_DEMO', false),
  },
},
```

**Look around first, for free.** Put `AEO_DEMO=true` in `.env`, then run:

```bash
npm run build && npm run develop
```

Open **AEO Tracker** in the admin menu. Demo mode fills the dashboard with made-up answers and makes no API calls.

You can also switch demo mode on or off in the admin, under **Settings > AEO Tracker > Configuration**, with no restart. Once you use that switch, it decides, and `AEO_DEMO` is ignored. The switch only works while no run is going, because a run keeps the mode it started with. If the mode changes between opening the run dialog and confirming it, nothing is started.

**Then use real answers.** Switch demo mode off there, or take `AEO_DEMO` out of `.env`. Then add your keys to `.env` and restart Strapi:

```bash
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
OPENAI_API_KEY=
```

Or add the keys in the admin, under **Settings > AEO Tracker > Configuration**. A key saved there is used instead of the one in `.env`, from the next run, with no restart. It is stored encrypted, using your app's `ENCRYPTION_KEY` (or the admin JWT secret if that is not set). If you change that secret, enter the keys again.

Any key you leave out only switches that model off. Keep `.env` out of Git. Demo answers never mix with real ones.

Start with one prompt: open it and press **Run this prompt**. After that, **Run now** asks them all.

## What it costs

Nothing runs by itself until you switch the schedule on. The Run now dialog shows the number of calls before you start.

> prompts × runs per prompt × AI models = answers

With the 8 starter prompts, 3 runs and 3 models, one run is **72 answers**, plus 72 small Haiku calls. Every day for 30 days, that is 2,160 answers.

As a rough guide, take a Claude or OpenAI answer that searches once, reads 20,000 tokens and writes 800. At the prices in the config, that is about 6 cents. The 48 Claude and OpenAI answers in a run would then be about $2.80, or about $84 a month if you run it daily. The token counts are an assumption, not a measurement, and Claude may search up to 5 times for one answer. Gemini comes on top.

After your first real run, the dashboard shows an estimate based on your own answers. Gemini has no price in the config, because I couldn't confirm the current one, so add it to get a full estimate. Check your providers' billing pages for the real amounts, and set a spending limit there.

Safety stops:

- A run that would make more than 500 calls is refused (`maxCallsPerRun`).
- A model that rejects your key, or fails 5 times in a row, is dropped for that run.
- **Stop** ends a run at once and keeps the answers so far.

## Why Gemini has no web search

Google's [Gemini API terms](https://ai.google.dev/gemini-api/terms) (read on December 21, 2026) don't let you store or analyze answers that use its search, or collect the links in them. This plugin does both. So Gemini answers from what the model already knows, and cites no pages. Expect its numbers to change mostly when Google changes the model. Adding search would need Google's written permission.

## What the numbers can and can't show

- **They are API answers.** The ChatGPT, Claude and Gemini apps add their own instructions, memory and location, so people may see other answers there.
- **They are a sample.** The dashboard gives a likely range beside your number. With few answers, a change of a few points can be chance. Repeated answers to the same prompt are alike, so the real uncertainty is somewhat larger than the range says.
- **They depend on your prompts.** A prompt that names a brand will nearly always bring that brand up. Use the "Prompts naming no brand" filter for a fairer picture.
- **They don't show how many people ask.** The APIs don't say how often a question is asked.
- **Tone is a model's reading**, so treat it as a hint.

## Settings

Everything except brands, prompts, API keys and demo mode is set in `config/plugins.ts`. These are the defaults you are most likely to change:

```ts
'aeo-tracker': {
  enabled: true,
  config: {
    runsPerPrompt: 3,
    schedule: { enabled: false, cron: '0 6 * * *', timezone: 'America/Los_Angeles' },
    maxCallsPerRun: 500,
    country: 'US', // where web searches come from, not set by default
    providers: {
      anthropic: { model: 'claude-sonnet-5-6', maxSearches: 5 },
      gemini: { model: 'gemini-3.8-flash' }, // add price: { input, output, search }
      openai: { model: 'gpt-6.2-sol' },
    },
    classifier: { enabled: true, model: 'claude-haiku-5-5' },
  },
},
```

- **OpenAI model:** `gpt-6.2-sol` costs about the same as Claude Sonnet. OpenAI also offers `chat-latest`, the quick model ChatGPT uses, which should be closer to ChatGPT but costs more ($5 in and $30 out per million tokens in December 2026). If you change a model, change its `price` too.
- **Searching:** the models decide for themselves whether to search, as they do in their apps. Each answer shows whether it did.
- **Several servers:** switch the schedule on for one only, or each will run it.

Under **Settings > Roles**, you can choose who may see the dashboard, who may change prompts and competitors, who may start runs that cost money, and who may manage API keys and demo mode.

## What to do next

The report opens with a short, ranked list of steps: prompts that need a page of yours, outside sites to get mentioned on, pages that were found but not cited, and setup fixes such as a competitor domain to add. The list is worked out from the saved answers by fixed rules, with no AI call, and it is ranked by how many answers each step touches. It tells you where to look first. It does not read your pages or the cited ones.

## Sites where you are left out

The **Citations** page and the report list the outside sites cited in answers that name a competitor and not you, with the competitors named and the pages cited. A mention on one of those sites is a way into such answers. This is read from the answers. The plugin does not open the cited pages, so it can't tell you what a page says.

Your own site and your competitors' sites are left out of this list. If a brand uses more than one address, add the others under **Other domains** when you edit the brand, so its pages are not counted as outside sites.

## Search details

For Claude and OpenAI, each answer is saved with more than its cited pages:

- **Search queries:** what the model typed into web search before answering.
- **Found but not cited:** every page the searches returned, so you can see which of your pages were found and passed over.
- **What each source backs:** the part of the answer a cited page supports.
- **Quoted passages:** the text Claude took from the cited page. OpenAI does not return this.

See them under **Search details** on each saved answer, on **Citations**, and in the report. They are saved from the run after you install this version; earlier answers do not have them. Asking OpenAI for the returned pages adds no cost.

## Share a report

**Report** turns one run into a written summary: how often your brand is named, where it does well, where it is missing, the sites that get cited, and what to keep in mind. Pick a run, then print it, copy it or download it as Markdown. The text is put together in code from the saved answers, so it makes no API calls.

It compares a run with the finished run before it, but only on prompts and exact AI models that both runs asked. A printed, copied or downloaded report says so itself when it shows demo data or a run that had not finished.

## Move your setup to another Strapi

Open **Runs and setup** and press **Export** to download your prompts and brands as a JSON file. On the other Strapi, press **Import** and pick that file.

- New prompts and brands are added. Competitors with the same name are updated to match the file. Nothing is deleted.
- Prompts match when the wording is the same, ignoring capital letters. They keep the wording they have, and only the topic and whether they are active are updated.
- Your own brand is left as it is, even if the file has different details for it. If the file's own brand is new to that Strapi, it is added as a competitor.
- API keys, saved answers and settings from `config/plugins.ts` are not in the file.
- Strapi accepts up to 1 MB of JSON by default. For a larger file, raise `jsonLimit` for `strapi::body` in `config/middlewares.ts`.

## Work on the code

```bash
npm install
npm test
npm run build
npm pack
```

`npm pack` makes a `.tgz` file you can install in a Strapi app with `npm install ./strapi-plugin-aeo-tracker-<version>.tgz`, to try a change before it is published.

To publish a new version, change `version` in `package.json`, then run `npm publish`. It runs the tests, both type checks, the build and `strapi-plugin verify` first, and stops if any of them fails.

- `server/src/lib/providers` has one file for each AI company.
- `server/src/lib/mentions.ts` decides what counts as a mention.
- `server/src/lib/stats.ts` holds the math.
- `server/src/services/runner.ts` makes the calls.
- `admin/src/pages` holds the screens.

## What was tested

In a new Strapi 5.67 app with SQLite, using stand-in servers that reply in the shape each provider documents: full runs, retries, a wrong key, a declined answer, stopping, a restart during a run, the schedule, permissions and every screen. Live runs were then made against Anthropic, Google and OpenAI in the same app. PostgreSQL and MySQL were not tested, so run one prompt first if you use either.
