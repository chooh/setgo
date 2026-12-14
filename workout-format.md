# SetGo Workout Format

A plain-text Markdown format for workouts that the SetGo interval timer can read.
It is meant to be easy for a person to write and read, and simple for the app to parse.

---

## 1. Model

```
Workout
├─ prep         countdown before the first exercise (optional)
└─ Block (A, B, C, …) — repeated N rounds
   └─ Exercise (done in order, then the round repeats)
        volume     reps OR time
        sides      none | per side (side, arm or leg) | alternating
        tempo      optional
        weight     optional
        rest       rest AFTER this exercise (default: none)
        video      optional
        notes      optional free text
```

- A workout is a sequence of blocks, done one after another.
- A block is a list of exercises done in order. The whole list is one **round**. After the last exercise, the round repeats until all rounds are done.
- There is no separate "rest between rounds": it is the `rest` of the block's last exercise.
- The `rest` of the very last exercise of the workout is ignored: when the last exercise ends, the workout is over.

---

## 2. Time format

**Every time value, for exercises, rest and preparation, is written as `mm:ss`.**

- Always 2 digits for minutes and 2 digits for seconds.
- Regex: `\d{2}:[0-5]\d`

| Duration | Write | Not |
|---|---|---|
| 20 seconds | `00:20` | `20s`, `0:20`, `:20` |
| 50 seconds | `00:50` | `50s`, `0:50` |
| 1 min 30 sec | `01:30` | `90s`, `1m30s`, `1:30` |
| 2 minutes | `02:00` | `2m`, `2:00`, `120s` |

A number without a colon is never a time. It always means reps.

---

## 3. Syntax

### Workout title

```markdown
# Workout title
```

One `#` line at the top of the workout.

### Preparation

```markdown
prep: 00:10
```

A countdown before the first exercise, written as `mm:ss`. One `prep:` line, not indented, before the first block. It is optional: if it is omitted, the workout starts right away with the first exercise. `prep: 00:00` is the same as no line.

### Block

```markdown
## A x3 — Optional block title
```

| Part | Meaning |
|---|---|
| `A` | Block id: a letter (A, B, C, …). |
| `x3` | Number of rounds, at most 50. Optional; if omitted, the block has **1** round. |
| `— title` | Optional block title after an em dash `—` (a plain ` - ` also works). |

### Exercise

```markdown
- <volume>[/side|/arm|/leg] [alt] <Exercise Name>
```

One list line per exercise, with any list marker: `-`, `*` or `+`. It starts with the volume, followed by the name.

| Volume | Meaning |
|---|---|
| `15` | 15 reps. The timer waits for the user to tap **Done**. |
| `00:50` | 50 seconds. The timer advances automatically. |

Sides modifiers:

| Modifier | Meaning | Example |
|---|---|---|
| `/side` | The value is for **one side**. The timer runs it twice, first left, then right; the switch is a signal, with no pause. The screen shows "Left Side", then "Right Side". | `- 00:20/side Split Squat Iso Hold` → 20 s left, signal, 20 s right |
| `/arm` | Same as `/side`, but for arms: "Left Arm", then "Right Arm". | `- 00:30/arm Single Arm Plank` |
| `/leg` | Same as `/side`, but for legs: "Left Leg", then "Right Leg". | `- 10/leg Single Leg Deadlift` |
| `alt` | Sides **alternate** within one set. The value is the **total** count. There is no side switch. | `- 20 alt Kneel to Squat` → 20 reps total, alternating legs |
| *(none)* | No sides. | `- 15 V-ups` |

Rules:
- For anything done on both sides one after another, always write the value **for one side**. Use `/arm` or `/leg` when the sides are arms or legs, and `/side` otherwise. Example: "1:00 total, 30 sec per arm" → `- 00:30/arm Single Arm Plank`.
- Never use `/side`, `/arm` or `/leg` together with `alt`.

### Exercise properties

A nested list (2 spaces, then a list marker) directly under an exercise belongs to it: one item per property or note. After Markdown rendering each item stays on its own line.

```markdown
- 20 alt Low Switch Landmine Cossack Squat
  - tempo: 2-0-2-0
  - weight: 3 kg
  - rest: 02:00
  - video: https://example.com/video
  - Any other item is a coach's note.
```

- Any list marker works: `-`, `*` or `+`.
- A key may be bold: `**rest:** 02:00`.
- A long note can wrap: indent the next line by 4 spaces, with no marker. It stays part of the same note.

| Key | Format | Meaning |
|---|---|---|
| `tempo:` | `E-P-C-P`, e.g. `3-1-2-0`, `2-0-X-0` | Eccentric (lowering) → pause at the bottom → concentric (lifting) → pause at the top, in seconds. `X` means explosive. |
| `weight:` | Free text, e.g. `3 kg`, `2 × 3 kg`, `bodyweight` | Load. |
| `rest:` | See below | Rest **after** this exercise. |
| `video:` | URL | Demo video. |
| *(any other item)* | Free text | Coach's note. Each item is one line of the notes. |

### Rest values

| Value | Meaning |
|---|---|
| *(no `rest:` line)* | No rest: go straight to the next exercise. This is the default. |
| `rest: 00:00` | Same as no rest (explicit). |
| `rest: 02:00` | Fixed countdown. |
| `rest: 01:30-02:00` | Range: the timer counts to the minimum, signals "you can go", and signals again at the maximum. |
| `rest: free` | As long as needed: a stopwatch counts up until the user taps **Go**. The reason can go in the notes. |

---

## 4. Special cases

**Several movements done back to back as one "exercise"** (e.g. "20 sec plank + 20 scap push-ups + 20 sec plank"): write each movement as its own exercise line. There is no rest between them.

```markdown
- 00:20 Plank
- 20 Scap Push-up
- 00:20 Plank
```

**AMRAP / ladders / "as many as possible in N minutes"**: write a single timed exercise for the whole time cap, and describe the scheme in the notes.

```markdown
## C x1 — AMRAP 2 min
- 02:00 Caterpillar + Push-up Ladder
  - rest: 01:00
  - Caterpillar + 1 push-up, then caterpillar + 2, then + 3,
    and keep adding 1 until 2 minutes are up.
```

**Exercise done for reps with no tempo**: just give the reps. The user taps **Done** when finished.

---

## 5. Converting a coach's program into this format

Typical source text (Russian coaching platform export) and how to map it:

| Source | Becomes |
|---|---|
| `A1)`, `A2)`, `B1)` … | Exercises of block A, B … in that order. |
| `A)` with a description listing several movements | One block. Each listed movement becomes its own exercise line. |
| `3 × 15 пвт` (пвт = reps) | Block rounds = 3 (`## A x3`); volume = `15`. All exercises in a block share the same number of sets, and that number is the round count. |
| `3 × 0:50` | Rounds = 3; volume = `00:50`. |
| `20 sec`, `2 min`, `1.5 минуты` | `00:20`, `02:00`, `01:30` |
| `3 rounds` / `3 круга` in a block description | `x3`. |
| `@ 3 кг` | `weight: 3 kg` |
| `15/side`, `20 sec/side`, `30 sec/arm`, `10/leg` | Value for one side with `/side`, `/arm` or `/leg`, matching the source ("рука" → `/arm`, "нога" → `/leg`, otherwise `/side`). If the source gives a total time for both sides (e.g. `1:00` + "30 sec/arm"), write the per-side value: `00:30/arm`. |
| "стороны чередуются", "ноги чередуются", "суммарно", "1 сторона = 1 повторение" | `alt`, and the number stays the total. |
| "2 сек вниз, без паузы, 2 сек вверх" | `tempo: 2-0-2-0` |
| "2 сек вниз, без паузы, резко вверх" | `tempo: 2-0-X-0` |
| "без отдыха" / "и сразу после" | No `rest:` line. |
| "отдых 2 минуты" | `rest: 02:00` on the exercise whose comment contains it. |
| "отдых 1.5-2 минуты", "отдых 2-2.5 минуты" | `rest: 01:30-02:00`, `rest: 02:00-02:30` |
| "отдых столько, сколько нужно…" | `rest: free` + the reason as a note. |
| Video link | `video: <url>` |
| "подготовка", "разминка перед стартом N сек" | `prep: mm:ss` before the first block. If the source says nothing, write `prep: 00:10`. |

**Leave out:**
- Platform UI text: `История`, `1 видео`, `Описание и состав`, `Комментарий тренера`.
- Client comments (`Комментарий клиента`) and logged results.
- Pure chit-chat in coach comments ("Уже опытный)", jokes). Keep everything that tells the user **how** to do the exercise.

**Other conversion rules:**
- Write every time value as `mm:ss` (see section 2), including times that appear in notes.
- Write the output in English, including notes (translate the coach's instructions).
- Keep exercise names as the coach wrote them.
- If a prescription appears twice (e.g. `3 × 15 пвт` and `3 × 15 пвт @ 3 кг`), use the more specific line.
- If something is ambiguous, such as whether a number is per side or total, make the most reasonable choice. Then add a note item starting with `CHECK:` that explains the doubt.
- Output only the Markdown workout, nothing else.

---

## 6. Full examples

### Example 1

```markdown
# Workout 1

prep: 00:10

## A x3 — For quality
- 00:20/side Split Squat Iso Hold
- 00:20 Plank
- 20 Scap Push-up
- 00:20 Plank
- 15 V-ups
  - rest: free
  - Rest as long as you need to do the planks and V-ups unbroken.

## B x3
- 20 alt Low Switch Landmine Cossack Squat
  - tempo: 2-0-2-0
  - No barbell. 1 side = 1 rep.
- 00:30/arm Single Arm Plank
  - rest: 02:00

## C x3
- 10 alt Archer Push-up
  - tempo: 2-0-X-0
  - 10 total, alternating sides.
- 20 Air Squats Knee Banded
  - tempo: 2-0-2-0
- 10 In-Out Squat Jump
  - rest: 02:00-02:30
```

### Example 2

```markdown
# Workout 2

prep: 00:10

## A x3
- 00:50 Deadbug
- 15/side Side Plank Raise
- 00:50 Wall Sit Heel Raise
  - rest: 01:30-02:00

## B x3
- 20 alt Kneel to Squat
  - Legs alternate, 20 total.
- 15/side Side Plank Powell Raise
  - weight: 3 kg
  - rest: 02:00

## C x1 — AMRAP 2 min
- 02:00 Caterpillar + Push-up Ladder
  - rest: 01:00
  - Caterpillar + 1 push-up, then caterpillar + 2, then + 3,
    and keep adding 1 until 02:00 is up.
```
