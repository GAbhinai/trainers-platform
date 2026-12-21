// Parse pasted text locally. The server validates all submitted fields again.
function parseEntries(text, lessons) {
  if (!text.trim()) throw Error('Paste some text first.');
  if (lessons) {
    if (!/^##[ \t]+/.test(text.trim()))
      throw Error('Start each lesson title with ## and a space.');
    return text
      .trim()
      .split(/^##[ \t]+/m)
      .slice(1)
      .map((block, index) => {
        const [topic, ...lines] = block.trim().split(/\r?\n/);
        const content = lines.join('\n').trim();
        if (!topic || !content)
          throw Error('Lesson ' + (index + 1) + ' needs a title and content.');
        return { topic, content };
      });
  }
  return text
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line, index) => {
      const parts = line
        .split(line.includes('\t') ? '\t' : '|')
        .map((x) => x.trim());
      const [prompt, optionA, optionB, optionC] = parts;
      const four =
        parts.length === 7 ||
        (parts.length === 6 && !/^[abc]$/i.test(parts[4]));
      const optionD = four ? parts[4] : '';
      const letter = (parts[four ? 5 : 4] || '').toUpperCase();
      const correct = 'ABCD'.indexOf(letter);
      const why = parts[four ? 6 : 5] || '';
      const choices = [
        optionA,
        optionB,
        optionC,
        ...(optionD ? [optionD] : []),
      ];
      if (
        parts.length > 7 ||
        !prompt ||
        choices.some((x) => !x) ||
        letter.length !== 1 ||
        correct < 0 ||
        correct >= choices.length ||
        new Set(choices.map((x) => x.toLowerCase())).size !== choices.length
      )
        throw Error(
          'Check row ' +
            (index + 1) +
            '. Use distinct options and a matching answer letter.',
        );
      return {
        prompt,
        optionA,
        optionB,
        optionC,
        optionD,
        correct: String(correct),
        why,
      };
    });
}
if (typeof module !== 'undefined') module.exports = parseEntries;
