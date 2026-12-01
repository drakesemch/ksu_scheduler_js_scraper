import puppeteer, { Page } from "puppeteer";

const freeze = async (waited: number) => new Promise((res) => setTimeout(res, waited));

const browser = await puppeteer.launch({
  headless: false,
});

const selectAllElements = async <T>(
  page: Page,
  selector: string,
  cb: (el: Element) => T
): Promise<T[]> => {
  const listEls = new Map<string, T>();
  let lastStop = "";
  let iter = 0;

  while (true) {
    let currentStop: string | undefined;

    const res = await page.$$eval(
      selector,
      (els, callbackFn) => {
        const fn = new Function(`return (${callbackFn})`)();

        return els.map((el) => {
          el.scrollIntoView();
          const key = el.outerHTML;
          const val = fn(el);
          return [key, val] as [string, T];
        });
      },
      cb.toString()
    );

    await freeze(1000 / 30);
    try {
      await (await page.$(`${selector}:last-of-type`))?.scrollIntoView();
    } catch (_) {
      continue;
    }

    if (!res.length) {
      iter++;
      if (iter >= 5) {
        break;
      }
      continue;
    }

    res.forEach(([key, val]) => {
      currentStop = key;
      listEls.set(key, val);
    });

    if (currentStop === lastStop) {
      iter++;
      if (iter >= 5) {
        break;
      }
      continue;
    }
    lastStop = currentStop ?? "";
    iter = 0;
  }

  return Array.from(listEls.values());
};

const semester = "Spring 2027";
const fields = ["department", "course", "section", "courseDetails", "meetingInformation", "dates", "instructors", "capacity", "specialConditions", "additionalInformation"];

console.info("Initalizing...");
const page = await browser.newPage();
console.info("Opening page...");
await page.goto('https://app.powerbi.com/view?r=eyJrIjoiMWQyZDlkMTItNzgzMC00YzdkLWI3OGQtZTg1NGI5NmJmYzU3IiwidCI6ImQ5YTJmYTcxLWQ2N2QtNGNiNi1iNTQxLTA2Y2NhYTgwMTNmYiIsImMiOjN9');
await page.setViewport({ width: 1920, height: 1080 });
console.info("Gathering semester data...");
(await page.waitForSelector(".slicer-dropdown-menu"))?.click();
const semesterSelectorId = await page.$eval(`.slicer-dropdown-menu`, (el) => el.getAttribute("aria-controls"));
await freeze(300);
const semesters = await selectAllElements(page, `#${semesterSelectorId} .slicerText`, (el) => el.textContent);
console.info("Selecting semester...");
(await page.$("body"))?.click();
await freeze(300);
(await page.$(".slicer-dropdown-menu"))?.click();
await freeze(300);
page.keyboard.press("ArrowDown");
await freeze(30);
page.keyboard.down("ArrowUp");
await freeze(3000);
page.keyboard.up("ArrowUp");
for (let i = 0; i < semesters.indexOf(semester); i++) {
  page.keyboard.press("ArrowDown");
  await freeze(30);
}
page.keyboard.press("Enter");

console.info("Querying data...");
(await page.$("body"))?.click();
await Bun.write(`./data/semesters.csv`, `semesters\n${semesters.join("\n")}`)
const data = await selectAllElements(page, `.mid-viewport .row`, (el) => Array.from(el.querySelectorAll("div")).map((d) => {
  function htmlToText(html: string): string {
    return html
      .replace(/<br\s*[\/]?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/ {2,}/g, " ")
      .trim();
  }

  return htmlToText(d.innerHTML);
}));

console.info("Saving data...");
const rowHeaders = fields.join(",") + "\n";
await Bun.write(`./data/${semester.replaceAll(" ","")}.csv`, rowHeaders + data.map((row) => row.join(",").replaceAll("\n","\\n")).join("\n"));
console.info("Closing instance...");

await page.close();
await browser.close();
process.exit(0);
