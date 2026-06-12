# Research: If the Player Were a Higgs Boson, What Attributes Would It Have?

*Ghost Particle design study — Alchemy Dynamics, June 12, 2026*

The question behind Higgs Form: take every measured property of the real Higgs boson
(PDG 2024) and translate it, one for one, into a player attribute. The result is a
character kit that is genuinely unusual for a game — slow, heavy, neutral, doomed,
and built entirely around an aura — and every part of it is real physics.

---

## 1. The real datasheet

| Property | Real value (PDG 2024) | What it means physically |
|---|---|---|
| Mass | 125.25 GeV/c² | ~133× a proton; heavier than most atoms |
| Spin | **0** | The only fundamental scalar ever observed — no intrinsic angular momentum, no preferred direction |
| Electric charge | 0 | Ignores electromagnetic fields entirely |
| Color charge | 0 | Ignores the strong force too |
| Mean lifetime | ~1.6 × 10⁻²² s | Exists, then doesn't. Travels less than an atomic radius before decaying |
| Coupling | Yukawa coupling **proportional to mass** | Interacts with particles *because* they have mass; the heavier they are, the stronger the pull. Massless particles (photons, gluons) don't couple to it directly at all |
| Self-coupling | Yes | The Higgs interacts with its own field — the only particle that gives *itself* mass |
| Production rate | ~1 in 10 billion LHC collisions | Legendary rarity is literal |
| Key decay channels | bb̄ (58%), WW (21%), gg (8%), ττ (6%), **γγ (0.2%)** | The γγ "golden channel" is rare but pristine — it's how the Higgs was actually discovered in 2012 |
| The field | Vacuum expectation value 246 GeV, fills all space | A Higgs boson is a localized ripple *of* the field — it doesn't move through the medium, it **is** the medium, briefly |

## 2. Translation into game attributes

### Mass 125 GeV → **Heavy momentum**
The signature *feel*. As the abstract Ghost you are weightless — instant response, instant
stop. In Higgs Form you are the heaviest fundamental particle ever observed: low
acceleration, high top speed, long coast. You commit to a direction the way a freight
train does. (`accel 14 → 6`, `drag 3.2 → 1.1`, `maxSpeed 7.5 → 9`.)

### Spin 0 → **Scalar Calm**
A scalar is identical from every direction — there is no axis, no wobble, no roll. In-game:
the Higgs Form camera never rolls, the wisp never tumbles, movement is eerily smooth.
A subtle attribute, but it's the most honest one: spin-0 is the property that makes the
Higgs unique in the entire Standard Model.

### Charge 0, color 0 → **Field Immunity**
Inside the frozen instant, the detector's residual solenoid current slowly drags the Ghost
sideways (the same 3.8 T field that curls every charged track in the collider phase). The
Higgs ignores both the electromagnetic and strong forces, so Higgs Form simply switches
that drift off. You fly true while everything around you remembers curvature.

### Yukawa coupling ∝ mass → **Mass Aura** (the core ability)
This is the Higgs' whole job: it couples to particles in proportion to their mass.
In-game, within a 4.2-unit aura:

- **Massive spirits lean toward you.** Top quarks (172.7 GeV) practically lunge; electrons
  (0.000511 GeV) barely stir. Pull strength scales with proximity.
- **Massless spirits ignore you completely.** Photons and gluons do not move — a built-in
  physics lesson you *feel*: the Higgs gives mass, and light has none to give.
- **Wider commune radius** (1.05 → 1.6): things couple to you now; you no longer have to
  chase them.

### Lifetime 1.6 × 10⁻²² s → **The Decay Clock**
Higgs Form is not a state you keep. It lasts 16 seconds (10²³ × scale — the game's one
cheeky unit conversion), displayed as a draining golden bar. No cancel button: once you
are the field, the clock belongs to the universe.

### Decay channels → **The Golden Decay (H → γγ)**
When the clock hits zero you decay the way the real Higgs announced itself at CERN:
two photons, back to back, at the speed of light. In-game the burst *names everything it
touches* — every unidentified spirit within 7 units is auto-communed by the light of your
death. Dying well is the strategy: drift to the densest cluster of unknowns before the
timer ends. (Branching realism: γγ is actually only 0.2% of decays — bb̄ dominates — but
γγ is the discovery channel of history, so it's the one you get.)

### Production rarity → **The Unlock**
You can't pick Higgs Form from a menu. You must find a Higgs the way CERN did: commune
with the W, the Z, and the top quark first, then fire above 5 TeV at high intensity and
hunt. Communing with the Higgs itself unlocks the form, permanently — you touched the
field once, and it remembers you.

### Self-coupling & the field → **The fantasy**
The narrative frame that ties it together: the Ghost is an observer *in* the universe;
the Higgs is a ripple *of* it. Assuming Higgs Form is the one moment the ghost stops
watching reality and briefly becomes part of its source code. The UI warms to gold, the
drone deepens, and for sixteen seconds everything heavy in creation leans toward you.

## 3. Attribute block (as shipped in `js/particles.js`)

```js
higgs: {
  accel: 6, drag: 1.1, maxSpeed: 9,   // 125 GeV of momentum
  scalarCalm: true,                    // spin 0 — no roll, no wobble
  fieldImmune: true,                   // charge 0, color 0
  massAura: 4.2, scanRadius: 1.6,      // Yukawa coupling ∝ mass
  lifetime: 16,                        // 1.6×10⁻²² s, ×10²³
  decayBurstRadius: 7,                 // H → γγ, the golden channel
}
```

## 4. Attributes considered and cut

- **bb̄ decay as the default ending** (58% branching ratio — two b-jets instead of two
  photons). Realistic, but jets are visually noisy and don't "name" things the way light
  does. The golden channel won on storytelling, as it did in 2012.
- **Vacuum instability ultimate** ("nucleate a true-vacuum bubble"). Spectacular, real
  cosmology, way too dark for a kids' game about making friends with particles.
- **Mass-granting** (touched spirits become heavier/slower permanently). Fun, but it
  punishes the player's own scan routes. The aura pull keeps the same idea reciprocal.
- **Spin-0 as "immune to spin attacks"** — Ghost Particle has no combat; repurposed as
  camera/movement calm.

## 5. Why this kit is good design, not just good physics

Every classic "power-up" makes you faster, lighter, freer. The Higgs inverts all of it:
you become *heavier*, *slower to start*, and *mortal* — and it's still strictly more
powerful, because the one thing you gain is the universe's own attractive force. The
timer converts power into urgency, the aura converts movement into positioning, and the
golden decay converts death into the best scoring event in the game. That inversion is
only possible because the real particle is this strange. The physics wrote the kit.
