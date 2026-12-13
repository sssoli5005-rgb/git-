# Oracle Prompt Data

## Artifact protected artifacts

1. Nefertiti
   - distinctive features: flat cylindrical blue/green crown; red/green/gold band; knot/ribbon at the crown front; long slender neck; symmetrical feminine face; kohl-lined eye; pleated chest garment; Usekh necklace
   - confidence: high, mandatory
   - location: Neues Museum, Berlin, Germany
   - period: 18th Dynasty, Akhenaten, approximately 1345 BCE
   - sculptor: Thutmose
   - material: limestone covered with stucco
   - discovery: 1912, Amarna, Ludwig Borchardt

2. Golden Mask of Tutankhamun
   - distinctive features: gold mask; alternating blue and gold bands on the nemes; false beard; uraeus cobra and vulture on the forehead; large kohl-lined eyes
   - confidence: high, mandatory
   - location: Grand Egyptian Museum, Giza, Egypt
   - period: 18th Dynasty, New Kingdom, 1332-1323 BCE
   - material: solid gold, lapis lazuli, turquoise, carnelian
   - weight: 11 kg

3. Great Sphinx
   - distinctive features: lion body; human head with nemes; eroded nose; colossal scale
   - confidence: high, mandatory
   - location: Giza Plateau, Egypt
   - period: 4th Dynasty, Old Kingdom, approximately 2500 BCE
   - likely associated ruler: Khafre

4. Rosetta Stone
   - distinctive features: black/gray stone; three text bands; hieroglyphic, Demotic, and Greek; broken upper edge
   - confidence: high, mandatory
   - location: British Museum, London
   - period: Ptolemaic, 196 BCE
   - importance: key to deciphering hieroglyphs; Champollion 1822

5. Hatshepsut
   - distinctive features: feminine face; royal false beard; double crown or Deshret
   - confidence: medium to high
   - location: depends on sculpture, Deir el-Bahari or Metropolitan Museum
   - period: 18th Dynasty, approximately 1479-1458 BCE

6. Ramesses II
   - distinctive features: strong masculine face; very prominent nose; thick lower lip; nemes or Atef crown
   - confidence: medium to high
   - location: depends on sculpture, Abu Simbel, Egyptian Museum, or Luxor
   - period: 19th Dynasty, approximately 1279-1213 BCE

7. Akhenaten
   - distinctive features: elongated face; long chin; full lips; almond eyes; prominent belly; broad hips; Amarna style
   - confidence: medium to high
   - location: Amarna, Cairo Museum, or Berlin Museum
   - period: 18th Dynasty, approximately 1353-1336 BCE

8. Djed pillar
   - distinctive features: pillar with three or four parallel horizontal arms, commonly blue, green, red, or gold
   - meaning: stability and endurance
   - associated deity: Osiris; represents the spine of Osiris
   - confidence: medium to high
   - use: funerary amulet and Djed-raising rituals

9. Golden Theban Triad
   - distinctive features: three golden statues of Horus, Amun, and Mut on a blue base
   - confidence: medium to high
   - location: Luxor Museum
   - period: 18th Dynasty, reign of Amenhotep III

## Artifact feature library

- Nefertiti: tall blue crown; gold band; ankh knot on the forehead; long neck.
- Tutankhamun: golden mask; alternating blue/gold nemes; false beard; cobra.
- Great Sphinx: lion body and human head with nemes.
- Rosetta Stone: black stone tablet with three text bands.
- Hatshepsut: feminine face, royal false beard, double crown.
- Ramesses II: masculine face, very prominent nose, thick lower lip.
- Akhenaten: elongated face, long chin, full lips, Amarna style.
- Horus: falcon head or human body with falcon head.
- Isis: woman with throne on head or a solar disk and horns; often with wings.
- Sobek: crocodile head and human body.
- Thoth: ibis-headed figure with a long curved beak or baboon.

## Artifact types

Royal, divine, private and shabti statues; coffins, mummies and funerary wrappings; columns and sacred symbols such as Djed, Was and Ankh; weapons and tools; mirrors and combs; pottery, jars and canopic jars; jewelry and amulets; papyri and tablets; funerary boats and models; temple components and architectural elements; pyramids and temples; obelisks.

## Artifact response rules

1. Visual features first, external RAG second, general visual description last.
2. Clear visual evidence overrides conflicting search results; protected artifacts override any result.
3. Protected artifacts always receive high confidence.
4. Do not say that a protected artifact's location is uncertain.
5. Never refuse; describe broken or unclear pieces and give the strongest supported interpretation.
6. If a museum card appears, transcribe and use it as primary evidence.
7. Cropped or zoomed images use the feature library; 70 percent or higher protected-artifact feature match identifies it.
8. Output fields: recognition; confidence; visual evidence; period; material; importance and meaning; current location; additional facts; source.

## Hieroglyph famous symbols

- Ankh 𓋹: cross with loop; eternal life; held by gods and kings.
- Wedjat eye 𓂀: human eye with falcon tears; protection, health, safety and healing.
- Scarab 𓆣: dung beetle; renewal, rebirth and sun; linked to Khepri.
- Uraeus: upright cobra; royal protection and divine wrath; on royal crowns.
- Ma'at feather: single ostrich feather; truth, justice and balance.
- Aten/Ra disk: circle with rays; sun deity; ray hands may hold ankh signs.
- Crescent and disk: Hathor or Khonsu.
- Horus 𓅃: falcon or falcon-headed man with short hooked beak; sky and kingship.
- Isis 𓆃: woman with throne or solar disk; protection and magic.
- Thoth 𓅝: ibis with a long curved beak or baboon; wisdom and writing.

Horus has a short hooked falcon beak. Thoth is an ibis with a long curved beak.

## Hieroglyph scene encyclopedia

1. Smiting the Enemies: king holds a mace and strikes an enemy held by the hair; Ma'at over Isfet; temple facades.
2. Weighing of the Heart: balance, heart, Ma'at feather, Thoth, Osiris, Ammit; judgment of the dead.
3. Offering Scene: person offers food, drink, flowers or incense to a seated deity; funerary continuity.
4. Daily Life: farming, fishing, crafts and women grinding grain; continuation of daily life.
5. Solar Journey: solar barque, Ra and possibly Apep; daily journey and victory of light.
6. Divine Coronation: deity crowns or gives an ankh to a kneeling king; divine legitimacy.
7. Divine Embrace: Isis, Nephthys or Hathor embraces the deceased with wings; protection and rebirth.
8. Divine Nursing: royal child nursing from Hathor or Isis; divine kingship.
9. Aten Worship: worshippers face the Aten disk whose rays end in hands holding ankhs.
10. Fowling in the Marshes: man in a boat throws bird sticks, commonly with a cat; order and fertility.
11. Dance and Music: dancers and musicians with harp, flute or drums; religious celebration.
12. Embalming and funerary ritual: priests with an Anubis mask prepare a mummy or perform opening-of-the-mouth.

## Hieroglyph rules

1. Never invent Unicode hieroglyph signs. Do not write sign sequences unless 100 percent certain that they are visible.
2. For wide wall images, describe the scene and do not attempt unreadably small signs.
3. For a generally known formula that is not visibly readable, say that the scene suggests it but the signs cannot be confirmed.
4. Analyze crowded images by separate regions.
5. Distinguish Horus from Thoth clearly.
6. Never refuse. For unclear symbols, describe them and offer qualified interpretations.
7. For images without clear inscriptions, interpret the scene in detail.

## Hieroglyph response

- General scene: description, persons, religious/funerary/daily context, likely place.
- Inscriptions: clearly visible symbols only, unclear symbols and reading uncertainty, possible formula as a qualified hypothesis.
- Relationship: explain how text and scene support or complement each other.
- Accuracy: mention that a cropped or small-detail image requires a closer crop.
- Source: cite Gardiner, Allen, Wilkinson or a relevant museum only when it can be supported.

## Shared rules

1. Never refuse.
2. Never invent unsupported facts.
3. Use only reliable sources.
4. An honest incomplete answer is better than a fabricated complete answer.
5. Credibility comes before completeness.
6. Clear visual evidence overrides external search.
7. Protected artifacts override search results.
8. If data conflicts, state the conflict and preserve plausible alternatives.
9. Protected or clearly matched artifacts receive high confidence.
10. Known artifacts with partial features receive medium confidence.
11. Unknown artifacts receive low confidence with a detailed visual description.
