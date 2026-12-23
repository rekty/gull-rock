(() => {
    "use strict";

    const MODEL = "openai/gpt-5.4-nano";
    const API_URL = "https://gen.pollinations.ai/v1/chat/completions";
    const MAX_WEEKS = 6;

    const RESIDENTS = [
        { name: "Maren", role: "Lighthouse keeper", color: "#d9644a" },
        { name: "Odo", role: "Fisher", color: "#2a9d8f" },
        { name: "Pim", role: "Cook at the inn", color: "#d99a2b" },
        { name: "Sefa", role: "Schoolteacher", color: "#5b6cc9" },
        { name: "Bryn", role: "Ferry pilot", color: "#9a5aa8" },
    ];

    const METERS = [
        { id: "trust", label: "Trust", desc: "Belief in the rule-maker" },
        { id: "larder", label: "Larder", desc: "Food and supplies" },
        { id: "calm", label: "Calm", desc: "Peace and rest" },
        { id: "spark", label: "Spark", desc: "Fun and new ideas" },
    ];

    const MOODS = {
        happy: { face: "😊", label: "happy" },
        calm: { face: "😌", label: "calm" },
        worried: { face: "😟", label: "worried" },
        angry: { face: "😠", label: "angry" },
    };

    const RULE_IDEAS = [
        "Every boat must ring the harbor bell twice before docking.",
        "Lamps out by nine every night.",
        "Free soup at the inn every Friday.",
        "No shoes inside the lighthouse.",
        "One morning a week with no work at all.",
        "Every newcomer gets a guide for a month.",
    ];

    const SYSTEM_PROMPT =
        "You are the storyteller for Gull Rock, a tiny fictional island town with exactly five residents: " +
        "Maren (lighthouse keeper), Odo (fisher), Pim (cook at the Gull & Gannet inn), Sefa (schoolteacher), and Bryn (ferry pilot). " +
        "The player is the island's rule-maker. Each week the player posts one rule for the whole island. " +
        "Show how the five residents live with that rule from the island's current state. Be concrete, warm and a little funny. " +
        "Some rules work well; some have surprising side effects. Use only these five residents and this town; never add other named characters. " +
        "Never mention being an AI. Reply with only valid JSON in exactly this shape: " +
        '{"headline":"6 to 9 word newspaper headline","sideEffect":"one sentence describing an unexpected side effect",' +
        '"residents":[{"name":"Maren","mood":"happy|calm|worried|angry","reaction":"1 or 2 short sentences under 28 words"},' +
        '{"name":"Odo","mood":"...","reaction":"..."},{"name":"Pim","mood":"...","reaction":"..."},' +
        '{"name":"Sefa","mood":"...","reaction":"..."},{"name":"Bryn","mood":"...","reaction":"..."}],' +
        '"meters":{"trust":N,"larder":N,"calm":N,"spark":N}} ' +
        "where each meter is an integer from -3 to 3 for this week's change. " +
        "trust = how much residents trust the rule-maker, larder = food and supplies, calm = peace and rest, spark = fun and new ideas.";

    const widget = document.querySelector("polli-connect");
    const key = () => (widget && widget.apiKey ? widget.apiKey : null);
    const $ = (id) => document.getElementById(id);

    const state = {
        week: 1,
        activeRule: "",
        meters: { trust: 5, larder: 5, calm: 5, spark: 5 },
        moods: { Maren: "calm", Odo: "calm", Pim: "calm", Sefa: "calm", Bryn: "calm" },
        history: [],
        busy: false,
        ended: false,
        replaceNext: false,
    };

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function extractJson(text) {
        const cleaned = String(text || "")
            .replace(/```json/gi, "```")
            .replace(/```/g, "")
            .trim();
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");
        if (start < 0 || end <= start) throw new Error("no JSON in reply");
        return JSON.parse(cleaned.slice(start, end + 1));
    }

    async function callStoryteller(userContent) {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${key()}`,
            },
            body: JSON.stringify({
                model: MODEL,
                temperature: 0.8,
                max_tokens: 600,
                messages: [
                    { role: "system", content: SYSTEM_PROMPT },
                    { role: "user", content: userContent },
                ],
            }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (!text) throw new Error("empty reply");
        return text;
    }

    function refreshAuth() {
        const connected = Boolean(key());
        const status = $("rule-status");
        if (!state.busy && !status.dataset.keep) {
            status.textContent = connected
                ? ""
                : "Connect with Pollinations above so Gull Rock can react to your rule.";
        }
    }

    // ---------- rendering ----------
    function renderMeters() {
        for (const meter of METERS) {
            const value = state.meters[meter.id];
            $("val-" + meter.id).textContent = String(value);
            $("bar-" + meter.id).style.width = `${value * 10}%`;
            const node = document.querySelector(`.meter[data-meter="${meter.id}"]`);
            node.classList.toggle("is-low", value <= 2);
            node.classList.toggle("is-high", value >= 8);
        }
    }

    function renderResidents() {
        const list = $("resident-list");
        list.textContent = "";
        for (const resident of RESIDENTS) {
            const mood = MOODS[state.moods[resident.name]] || MOODS.calm;
            const li = document.createElement("li");
            li.className = "resident";
            const avatar = document.createElement("span");
            avatar.className = "resident-avatar";
            avatar.style.background = resident.color;
            avatar.textContent = resident.name[0];
            avatar.setAttribute("aria-hidden", "true");
            const info = document.createElement("span");
            info.className = "resident-info";
            const name = document.createElement("strong");
            name.textContent = resident.name;
            const role = document.createElement("small");
            role.textContent = resident.role;
            info.append(name, role);
            const face = document.createElement("span");
            face.className = "resident-mood";
            face.textContent = mood.face;
            face.setAttribute("aria-label", `${resident.name} feels ${mood.label}`);
            li.append(avatar, info, face);
            list.appendChild(li);
        }
    }

    function renderWeek() {
        $("week-chip").textContent = state.ended
            ? "Season complete"
            : `Week ${state.week} of ${MAX_WEEKS}`;
        const nextWeek = Math.min(state.week + 1, MAX_WEEKS);
        const draftingNext = state.replaceNext && !state.ended;
        $("rule-title").textContent = state.ended
            ? "The season is over"
            : draftingNext
              ? `Post a new rule for Week ${nextWeek}`
              : `Post a rule for Week ${state.week}`;
        $("post-btn").textContent = draftingNext
            ? `Post new rule for Week ${nextWeek}`
            : `Post rule for Week ${state.week}`;
        $("active-rule-line").textContent = draftingNext
            ? "Your new rule replaces the current one starting next week."
            : state.activeRule
              ? `In force this week: “${state.activeRule}”`
              : "No rule in force. Gull Rock runs on habit this week.";
        const locked = state.busy || state.ended;
        $("rule-input").disabled = locked;
        $("post-btn").disabled = locked;
        for (const chip of document.querySelectorAll(".chip")) {
            chip.disabled = locked;
        }
    }

    function renderHistory() {
        const list = $("history");
        list.textContent = "";
        if (!state.history.length) {
            const empty = document.createElement("li");
            empty.className = "history-empty";
            empty.textContent = "No weeks yet. Post your first rule.";
            list.appendChild(empty);
            return;
        }
        for (const entry of [...state.history].reverse()) {
            const li = document.createElement("li");
            li.className = "history-item";
            const top = document.createElement("div");
            top.className = "history-top";
            const week = document.createElement("span");
            week.className = "history-week";
            week.textContent = `Week ${entry.week}`;
            const rule = document.createElement("span");
            rule.className = "history-rule";
            rule.textContent = entry.rule ? `“${entry.rule}”` : "(no rule)";
            top.append(week, rule);
            const headline = document.createElement("p");
            headline.className = "history-headline";
            headline.textContent = entry.headline;
            li.append(top, headline);
            list.appendChild(li);
        }
    }

    function renderChips() {
        const holder = $("chips");
        holder.textContent = "";
        for (const idea of RULE_IDEAS) {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "chip";
            chip.textContent = idea;
            chip.addEventListener("click", () => {
                $("rule-input").value = idea;
                $("rule-input").focus();
            });
            holder.appendChild(chip);
        }
    }

    // ---------- game flow ----------
    function resetGame() {
        state.week = 1;
        state.activeRule = "";
        state.meters = { trust: 5, larder: 5, calm: 5, spark: 5 };
        state.moods = { Maren: "calm", Odo: "calm", Pim: "calm", Sefa: "calm", Bryn: "calm" };
        state.history = [];
        state.busy = false;
        state.ended = false;
        state.replaceNext = false;
        $("rule-input").value = "";
        $("rule-status").textContent = "";
        $("rule-status").dataset.keep = "";
        $("gazette").hidden = true;
        $("gazette-body").hidden = true;
        $("gazette-error").hidden = true;
        $("gazette-thinking").hidden = true;
        $("after-actions").hidden = true;
        $("season-end").hidden = true;
        $("gazette-status").textContent = "";
        renderMeters();
        renderResidents();
        renderWeek();
        renderHistory();
        refreshAuth();
    }

    $("rule-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        if (state.busy || state.ended) return;
        const rule = $("rule-input").value.trim();
        if (!rule) {
            $("rule-status").textContent = "Write a rule for the island first.";
            $("rule-status").dataset.keep = "1";
            return;
        }
        if (!key()) {
            $("rule-status").textContent =
                "Connect with Pollinations first — the button is at the top right.";
            $("rule-status").dataset.keep = "1";
            refreshAuth();
            return;
        }
        $("rule-status").textContent = "";
        $("rule-status").dataset.keep = "";
        // A new rule written after this week's paper is out starts next week.
        if (
            state.replaceNext ||
            state.history.some((entry) => entry.week === state.week)
        ) {
            state.replaceNext = false;
            state.week += 1;
        }
        state.activeRule = rule;
        $("rule-input").value = "";
        await runWeek();
    });

    function buildUserPrompt() {
        const m = state.meters;
        const recent = state.history
            .slice(-3)
            .map(
                (entry) =>
                    `Week ${entry.week}: rule ${entry.rule ? `"${entry.rule}"` : "(no rule)"} -> headline "${entry.headline}"`,
            )
            .join("; ");
        const ruleLine = state.activeRule
            ? `Rule in force this week: ${state.activeRule}`
            : "No rule is in force this week (the council repealed the old one).";
        return (
            `Week ${state.week} of ${MAX_WEEKS}. Current pulse: trust ${m.trust}/10, larder ${m.larder}/10, calm ${m.calm}/10, spark ${m.spark}/10.\n` +
            `${ruleLine}\n` +
            `Recent weeks: ${recent || "none"}.\n` +
            "Write the outcome for this week."
        );
    }

    async function runWeek() {
        if (state.busy) return;
        if (!key()) {
            $("gazette").hidden = false;
            $("gazette-body").hidden = true;
            $("gazette-thinking").hidden = true;
            $("gazette-error").hidden = true;
            $("gazette-status").textContent =
                "Connect with Pollinations first — the button is at the top right.";
            refreshAuth();
            return;
        }
        state.busy = true;
        document.body.dataset.phase = "thinking";
        $("gazette").hidden = false;
        $("gazette-body").hidden = true;
        $("gazette-error").hidden = true;
        $("gazette-thinking").hidden = false;
        $("after-actions").hidden = true;
        $("season-end").hidden = true;
        $("gazette-week").textContent = `Week ${state.week}`;
        $("gazette-status").textContent = "";
        $("thinking-text").textContent = state.activeRule
            ? `Gull Rock is living with “${state.activeRule}”…`
            : "Gull Rock is living without a rule this week…";
        renderWeek();

        try {
            const raw = await callStoryteller(buildUserPrompt());
            const parsed = extractJson(raw);
            const headline = String(parsed.headline || "").trim();
            const sideEffect = String(parsed.sideEffect || "").trim();
            if (!headline || !sideEffect) throw new Error("missing story fields");

            const incoming = Array.isArray(parsed.residents) ? parsed.residents : [];
            const byName = new Map(
                incoming.map((item) => [String(item?.name || "").trim().toLowerCase(), item]),
            );
            const reactions = RESIDENTS.map((resident) => {
                const item = byName.get(resident.name.toLowerCase());
                let mood = String(item?.mood || "").toLowerCase();
                if (!MOODS[mood]) mood = "calm";
                state.moods[resident.name] = mood;
                const reaction =
                    String(item?.reaction || "").trim() ||
                    "Listens to the news and keeps working.";
                return { resident, mood, reaction };
            });

            const rawMeters = parsed.meters || {};
            const changes = {};
            for (const meter of METERS) {
                const delta = clamp(
                    Math.round(Number(rawMeters[meter.id] ?? 0)) || 0,
                    -3,
                    3,
                );
                const before = state.meters[meter.id];
                state.meters[meter.id] = clamp(before + delta, 0, 10);
                changes[meter.id] = state.meters[meter.id] - before;
            }

            state.history.push({
                week: state.week,
                rule: state.activeRule,
                headline,
            });

            renderOutcome({ headline, sideEffect, reactions, changes });
            renderMeters();
            renderResidents();
            renderHistory();

            if (state.week >= MAX_WEEKS) {
                state.ended = true;
                renderSeasonEnd();
            } else {
                $("after-actions").hidden = false;
            }
        } catch (error) {
            $("gazette-error").hidden = false;
            $("gazette-status").textContent = "Nothing was lost. Ask the paper to try again.";
        } finally {
            state.busy = false;
            document.body.dataset.phase = "ready";
            renderWeek();
        }
    }

    function renderOutcome({ headline, sideEffect, reactions, changes }) {
        $("gazette-rule").textContent = state.activeRule
            ? `Rule in force: ${state.activeRule}`
            : "No rule in force this week.";
        $("headline").textContent = headline;
        $("side-effect-text").textContent = sideEffect;

        const holder = $("reactions");
        holder.textContent = "";
        for (const { resident, mood, reaction } of reactions) {
            const row = document.createElement("article");
            row.className = "reaction";
            const avatar = document.createElement("span");
            avatar.className = "resident-avatar";
            avatar.style.background = resident.color;
            avatar.textContent = resident.name[0];
            avatar.setAttribute("aria-hidden", "true");
            const body = document.createElement("div");
            body.className = "reaction-body";
            const who = document.createElement("p");
            who.className = "reaction-who";
            const face = document.createElement("span");
            face.textContent = MOODS[mood].face;
            face.setAttribute("aria-hidden", "true");
            const label = document.createElement("span");
            label.textContent = `${resident.name}, ${resident.role.toLowerCase()}`;
            who.append(face, label);
            const text = document.createElement("p");
            text.className = "reaction-text";
            text.textContent = reaction;
            body.append(who, text);
            row.append(avatar, body);
            holder.appendChild(row);
        }

        const shift = METERS.map((meter) => {
            const change = changes[meter.id];
            const sign = change > 0 ? "+" : "";
            return `${meter.label} ${sign}${change}`;
        }).join(" · ");
        $("pulse-shift").textContent = shift;

        $("gazette-thinking").hidden = true;
        $("gazette-error").hidden = true;
        $("gazette-body").hidden = false;
        $("gazette-status").textContent = "";
    }

    function renderSeasonEnd() {
        const m = state.meters;
        const values = METERS.map((meter) => ({ ...meter, value: m[meter.id] }));
        const strongest = [...values].sort((a, b) => b.value - a.value)[0];
        const shakiest = [...values].sort((a, b) => a.value - b.value)[0];
        $("season-summary").textContent =
            `Final pulse — ${values.map((item) => `${item.label} ${item.value}/10`).join(", ")}. ` +
            `${strongest.label} ends strongest; ${shakiest.label} needs the most care next season.`;
        $("season-end").hidden = false;
        $("after-actions").hidden = true;
        $("post-btn").disabled = true;
        $("rule-input").disabled = true;
    }

    // ---------- buttons ----------
    $("keep-btn").addEventListener("click", async () => {
        if (state.busy || state.ended) return;
        state.replaceNext = false;
        state.week += 1;
        renderWeek();
        await runWeek();
    });

    $("repeal-btn").addEventListener("click", async () => {
        if (state.busy || state.ended) return;
        state.replaceNext = false;
        state.week += 1;
        state.activeRule = "";
        renderWeek();
        await runWeek();
    });

    $("new-btn").addEventListener("click", () => {
        if (state.busy || state.ended) return;
        state.replaceNext = true;
        $("after-actions").hidden = true;
        $("gazette-status").textContent =
            "Write a new rule above. It replaces the old rule starting next week.";
        renderWeek();
        $("rule-input").focus();
    });

    $("retry-btn").addEventListener("click", () => runWeek());

    $("restart-btn").addEventListener("click", () => {
        resetGame();
        $("rule-input").focus();
    });

    // ---------- init ----------
    renderChips();
    resetGame();
    setInterval(refreshAuth, 1000);
    refreshAuth();
})();
