const scraperJob = require("../services/productScraperJob");

exports.startProductUpdate = (_req, res) => {
  const result = scraperJob.start();
  if (result.alreadyRunning) {
    return res.status(409).json({
      message: "به‌روزرسانی دیگری در حال اجرا است.",
      job: result.job,
    });
  }
  return res.status(202).json({ job: result.job });
};

exports.getProductUpdateStatus = (_req, res) => {
  res.json({ job: scraperJob.getJob() });
};
