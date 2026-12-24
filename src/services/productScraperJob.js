const { spawn } = require("child_process");
const path = require("path");

const projectRoot = process.env.SCRAPER_ROOT
  ? path.resolve(process.env.SCRAPER_ROOT)
  : path.resolve(__dirname, "../../..");
const scraperPath = path.join(projectRoot, "scrape_prices_full.py");

const initialJob = () => ({
  status: "idle",
  progress: 0,
  message: "در انتظار شروع به‌روزرسانی",
  logs: [],
  startedAt: null,
  finishedAt: null,
});

let job = initialJob();
let activeChild = null;

const appendLog = (text) => {
  const lines = String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  job.logs.push(...lines);
  if (job.logs.length > 300) job.logs.splice(0, job.logs.length - 300);
};

const updateProgressFromOutput = (output) => {
  const text = String(output);
  const detailProgress = text.match(/\[(\d+)\/(\d+)\]\s+Fetching:/i);
  if (detailProgress) {
    const current = Number(detailProgress[1]);
    const total = Number(detailProgress[2]);
    if (total > 0) job.progress = Math.max(job.progress, Math.min(78, 38 + Math.round((current / total) * 40)));
  } else if (/Daily update completed successfully/i.test(text)) {
    job.progress = 100;
  } else if (/Database sync/i.test(text) || /Syncing/i.test(text)) {
    job.progress = Math.max(job.progress, 88);
  } else if (/Product details:/i.test(text)) {
    job.progress = Math.max(job.progress, 38);
  } else if (/\[scroll \d+\]/i.test(text)) {
    job.progress = Math.max(job.progress, 25);
  } else if (/Loaded product list/i.test(text)) {
    job.progress = Math.max(job.progress, 18);
  }
};

const handleOutput = (text) => {
  appendLog(text);
  updateProgressFromOutput(text);
  const lines = String(text).trim().split(/\r?\n/).filter(Boolean);
  const lastLine = lines[lines.length - 1];
  if (lastLine) job.message = lastLine.replace(/^\[[^\]]+\]\s*/, "");
};

const runCandidate = (candidates, index = 0) => {
  if (index >= candidates.length) {
    job.status = "failed";
    job.finishedAt = new Date().toISOString();
    job.message = "هیچ مفسر Python قابل استفاده‌ای پیدا نشد.";
    appendLog(job.message);
    activeChild = null;
    return;
  }

  const candidate = candidates[index];
  const child = spawn(candidate.command, [...candidate.args, scraperPath], {
    cwd: projectRoot,
    env: { ...process.env, PYTHONUNBUFFERED: "1" },
    windowsHide: true,
  });
  activeChild = child;

  let started = false;
  child.once("spawn", () => {
    started = true;
  });

  child.once("error", () => {
    if (!started) runCandidate(candidates, index + 1);
  });

  child.stdout?.on("data", (data) => handleOutput(data.toString()));
  child.stderr?.on("data", (data) => handleOutput(data.toString()));

  child.once("close", (code) => {
    if (!started) return;
    activeChild = null;
    job.finishedAt = new Date().toISOString();
    if (code === 0) {
      job.status = "completed";
      job.progress = 100;
      job.message = "به‌روزرسانی محصولات با موفقیت انجام شد.";
    } else {
      job.status = "failed";
      job.message = `اجرای اسکریپت با کد خروج ${code} پایان یافت.`;
      appendLog(job.message);
    }
  });
};

const getJob = () => ({ ...job, logs: [...job.logs] });

const start = () => {
  if (job.status === "running") return { alreadyRunning: true, job: getJob() };

  job = {
    status: "running",
    progress: 5,
    message: "در حال آماده‌سازی اجرای اسکریپت...",
    logs: [],
    startedAt: new Date().toISOString(),
    finishedAt: null,
  };

  const configured = process.env.PYTHON_EXECUTABLE;
  const candidates = configured
    ? [{ command: configured, args: [] }]
    : process.platform === "win32"
      ? [
          { command: "python", args: [] },
          { command: "py", args: ["-3"] },
          { command: "python3", args: [] },
        ]
      : process.env.SCRAPER_ROOT
        ? [
            { command: "python3", args: [] },
          ]
        : [
          { command: "python3", args: [] },
          { command: "python", args: [] },
        ];

  runCandidate(candidates);
  appendLog(`شروع اجرای اسکریپت: ${scraperPath}`);
  return { alreadyRunning: false, job: getJob() };
};

module.exports = { getJob, start };
