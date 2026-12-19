# Recording script: voice assistant demo

Read the question exactly as written. Each one was tested on MeiteiLon-2B (greedy decoding, two-sentence
replies, the same settings as the voice assistant), and these gave the clearest, most complete answers
out of 57 questions tried. English lines are IndicTrans2 translations of the real replies.

## Pick these

**1. Why is education important?**

> ꯃꯍꯩ-ꯃꯁꯤꯡ ꯇꯝꯕ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?

Reply: *Education is very important as it enables a person to understand their own needs and aspirations,
and encourages them to live a better life… It can improve their quality of life.*

**2. Why is a mother important?**

> ꯃꯃꯥ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?

Reply: *A mother is a person's best friend, a family member and a companion. Mothers are there at all times
to help and support their children.*

## Backups

**3. Why is family important?**

> ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?

Reply: *Family is the most important part of a person's life. Family ties help people build their attitudes,
knowledge and habits, which help them live a better life.*

**4. Why is music important?**

> ꯏꯁꯩ-ꯅꯣꯡꯃꯥꯏ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?

Reply: *Music is important because it is a powerful way to express a person's thoughts, behaviour and emotions.
It can give us a better life, bring joy to our hearts, and help us see the world around us.*

## Avoid

- "How can I…" questions: the reply starts a numbered list, and the two-sentence cut ends it on a bare "1.".
- Questions about specific facts, names, places or dates: the model can make things up.
- Changing the wording: small changes can change the answer a lot (for example, "Why is friendship
  important?" and "Why are teachers important?" gave nonsense).

## Recording

- Quiet room, phone close to your mouth, half a second of silence before and after.
- Three takes of each question.
- Send the files: each take is run through the whole pipeline (speech recognition, MeiteiLon-2B, speech),
  and the take with an exact transcript is used. The speech recogniser can mishear a word, and a different
  transcript can change the answer.
