import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { createAppValidationPipe } from './common/pipes/app-validation.pipe.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const trustProxy = process.env.TRUST_PROXY?.trim();
  if (trustProxy) {
    const lowerTrustProxy = trustProxy.toLowerCase();
    if (/^\d+$/.test(trustProxy)) {
      app.set('trust proxy', Number(trustProxy));
    } else if (lowerTrustProxy === 'true') {
      app.set('trust proxy', 1);
    } else if (lowerTrustProxy === 'false') {
      app.set('trust proxy', false);
    } else {
      app.set('trust proxy', trustProxy);
    }
  }

  app.enableCors();
  app.useGlobalPipes(createAppValidationPipe());

  const config = new DocumentBuilder()
    .setTitle('PandAI API')
    .setDescription('PandAI Backend REST API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();