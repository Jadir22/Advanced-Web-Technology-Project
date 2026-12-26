import { NestFactory } from "@nestjs/core";
import {
  DocumentBuilder,
  SwaggerModule,
} from "@nestjs/swagger";
import { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "@/src/app.module";
import * as dotenv from "dotenv";
import {
  Request,
  Response,
  NextFunction,
} from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { join } from "path";

dotenv.config();

async function bootstrap() {
  const app =
    await NestFactory.create<NestExpressApplication>(
      AppModule,
    );

  // Static assets
  app.useStaticAssets(join(process.cwd(), "uploads"), {
    prefix: "/uploads/",
  });

  const expressApp =
    app.getHttpAdapter().getInstance();

  expressApp.set("trust proxy", true);

  // Security headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: [
            "'self'",
            "data:",
            "validator.swagger.io",
          ],
          connectSrc: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );

  // 1. HTTP request logger
  app.use(
    (
      req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      const now = new Date()
        .toISOString()
        .replace("T", " ")
        .replace(/\..+/, "");

      console.log(
        `[HTTP] [${now}] ${req.method} ${req.path}`,
      );

      next();
    },
  );

  // 2. Cookie parser
  const cookieSecret = process.env.COOKIE_SECRET;

  app.use(cookieParser(cookieSecret));

  // 3. CORS configuration
  const allowedOrigins = (
    process.env.CORS_ORIGINS || ""
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Accept",
    ],
    maxAge: 86400,
  });

  // 4. Swagger API documentation
  const config = new DocumentBuilder()
    .setTitle("LostLink API")
    .setDescription(
      "REST API documentation for the LostLink Lost and Found Management System. " +
        "Includes authentication, user management, reports, report images, " +
        "categories, matching, payments, notifications and chat.",
    )
    .setVersion("1.0")
    .addBearerAuth(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "Enter your JWT access token",
      },
      "bearer",
    )
    .build();

  const document =
    SwaggerModule.createDocument(app, config);

  SwaggerModule.setup("api", app, document, {
    customSiteTitle: "LostLink API Documentation",
    swaggerOptions: {
      persistAuthorization: false,
    },
  });

  // 5. Start application
  const port = Number(process.env.PORT || 5001);

  await app.listen(port);

  console.log(
    `LostLink backend running on http://localhost:${port}`,
  );

  console.log(
    `Swagger documentation available at http://localhost:${port}/api`,
  );
}

void bootstrap();