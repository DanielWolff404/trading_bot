import pino from "pino";

const transport =
  process.env.NODE_ENV === "development"
    ? pino.transport({
        target: "pino-pretty",
        options: {
          colorize: true,
          singleLine: false,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
        },
      })
    : undefined;

export const logger = pino(
  {
    level: process.env.LOG_LEVEL || "info",
    base: {
      env: process.env.NODE_ENV,
    },
  },
  transport
);

export const getLogger = (name: string) => logger.child({ name });
