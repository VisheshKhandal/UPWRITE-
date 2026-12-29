import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../src/config/database";
import { InboundEmailModel, InboundEmailSource, InboundProcessingStatus } from "../src/models/InboundEmail";
import { inboundEmailIngestionService } from "../src/services/inboundEmailIngestion.service";
import { inboundEmailReceivingService } from "../src/services/inboundEmailReceiving.service";
import { maskEmailForLog } from "../src/services/inboundEmailSecurity.service";

const parseArgs = (argv: string[]) => {
  const args: {
    dryRun: boolean;
    limit: number;
    since?: Date;
    until?: Date;
    delayMs: number;
  } = {
    dryRun: false,
    limit: 100,
    delayMs: 250
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--dry-run") {
      args.dryRun = true;
    } else if (token === "--limit" && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) args.limit = Math.min(1000, Math.floor(parsed));
      i += 1;
    } else if (token === "--since" && argv[i + 1]) {
      const d = new Date(argv[i + 1]);
      if (!Number.isNaN(d.getTime())) args.since = d;
      i += 1;
    } else if (token === "--until" && argv[i + 1]) {
      const d = new Date(argv[i + 1]);
      if (!Number.isNaN(d.getTime())) args.until = d;
      i += 1;
    } else if (token === "--delay-ms" && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isFinite(parsed) && parsed >= 0) args.delayMs = Math.floor(parsed);
      i += 1;
    }
  }

  return args;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const run = async () => {
  const args = parseArgs(process.argv.slice(2));
  console.log("[import-inbound] Starting historical inbound email reconciliation", {
    dryRun: args.dryRun,
    limit: args.limit,
    since: args.since?.toISOString(),
    until: args.until?.toISOString()
  });

  await connectDatabase();

  let imported = 0;
  let skipped = 0;
  let failed = 0;
  let seen = 0;
  let after: string | undefined;
  let hasMore = true;

  try {
    while (hasMore && seen < args.limit) {
      const pageLimit = Math.min(50, args.limit - seen);
      const page = await inboundEmailReceivingService.listReceivedEmails({
        limit: pageLimit,
        ...(after ? { after } : {})
      });

      const items = Array.isArray(page.data) ? page.data : [];
      if (!items.length) break;

      for (const item of items) {
        if (seen >= args.limit) break;
        seen += 1;

        const createdAt = item.created_at ? new Date(item.created_at) : null;
        if (args.since && createdAt && createdAt < args.since) {
          skipped += 1;
          continue;
        }
        if (args.until && createdAt && createdAt > args.until) {
          skipped += 1;
          continue;
        }

        const existing = await InboundEmailModel.findOne({ resendEmailId: item.id })
          .select("_id processingStatus")
          .lean();

        if (existing?.processingStatus === InboundProcessingStatus.PROCESSED) {
          skipped += 1;
          continue;
        }

        if (args.dryRun) {
          console.log("[dry-run] Would import inbound email", {
            resendEmailId: item.id,
            from: maskEmailForLog(item.from),
            createdAt: item.created_at
          });
          imported += 1;
          continue;
        }

        try {
          const res = await inboundEmailIngestionService.processReceivedEmailById(item.id, {
            source: InboundEmailSource.HISTORICAL_IMPORT
          });
          if (res.status === "processed") {
            imported += 1;
          } else {
            skipped += 1;
          }
        } catch (error) {
          failed += 1;
          console.error("[import-inbound] Failed to import email", {
            resendEmailId: item.id,
            reason: error instanceof Error ? error.message : "Unknown error"
          });
        }

        if (args.delayMs > 0) {
          await sleep(args.delayMs);
        }
      }

      hasMore = Boolean(page.has_more);
      after = items[items.length - 1]?.id;
      if (!after) break;

      if (hasMore && args.delayMs > 0) {
        await sleep(args.delayMs);
      }
    }
  } finally {
    await disconnectDatabase();
  }

  console.log("[import-inbound] Reconciliation complete", {
    scanned: seen,
    imported,
    skipped,
    failed,
    dryRun: args.dryRun
  });

  if (failed > 0) {
    process.exitCode = 1;
  }
};

run().catch((error) => {
  console.error("[import-inbound] Fatal error:", error instanceof Error ? error.message : error);
  process.exit(1);
});
