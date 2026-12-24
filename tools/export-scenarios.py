"""Package the built-in examples without executing their contents."""
import json
import re
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent.parent
names = {
    "java": "Main.java", "jbang": "Main.java", "c": "main.c",
    "python": "lesson.py", "django": "lesson.py", "html": "index.html",
    "ts": "card.ts", "js": "lesson.js", "server": "app.js",
    "jsp": "index.jsp", "sql": "practice.sql", "mongosh": "practice.js",
    "text": "activity.txt", "shell": "commands.txt",
}

with ZipFile(root / "Scenarios.zip", "w", compression=ZIP_DEFLATED) as archive:
    count = 0
    for file in sorted((root / "backend" / "models" / "scenarios").glob("*.json")):
        lessons = json.loads(file.read_text(encoding="utf-8"))
        for number, (title, examples) in enumerate(lessons.items(), 1):
            topic = re.sub("[^a-z0-9]+", "-", title.lower()).strip("-")
            for index, item in enumerate(examples, 1):
                folder = f"{file.stem}/{number:02d}-{topic}/example-{index}/"
                archive.writestr(folder + names[item["lang"]], item["code"] + "\n")
                notes = [title, item["question"], item["run"],
                         "Expected output\n" + item["output"],
                         "Explanation\n" + item["explanation"]]
                archive.writestr(folder + "README.txt", "\n\n".join(notes) + "\n")
                count += 1
    archive.writestr("README.txt", f"{count} worked examples\n\n"
                     "Extract the archive. Choose a course, lesson and example. "
                     "Open README.txt inside that example before running the program. "
                     "Run one example at a time. Use a local practice database for database exercises. "
                     "For Java files with //DEPS, use JBang as specified in the example. "
                     "The workshop design course contains facilitator scripts.")
    print(f"Packaged {count} examples")
