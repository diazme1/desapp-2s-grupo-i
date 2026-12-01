import { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import { configureApp } from '../../../src/configure-app';

describe('configureApp', () => {
  afterEach(() => jest.restoreAllMocks());

  it('publishes the API identity and monitoring routes in Swagger', () => {
    const schema: Record<string, unknown> = { type: 'object' };
    const document = {
      components: { schemas: { HealthResponseDto: schema } },
      openapi: undefined as string | undefined,
      security: undefined as unknown[] | undefined,
    };
    const createDocument = jest
      .spyOn(SwaggerModule, 'createDocument')
      .mockReturnValue(document as never);
    const setup = jest
      .spyOn(SwaggerModule, 'setup')
      .mockImplementation(() => undefined);
    const app = {
      use: jest.fn(),
      useGlobalFilters: jest.fn(),
      useGlobalInterceptors: jest.fn(),
      useGlobalPipes: jest.fn(),
    } as unknown as INestApplication;

    configureApp(app);

    const swaggerConfig = createDocument.mock.calls[0][1];
    expect(swaggerConfig.info.title).toBe('Football Player Market API');
    expect(swaggerConfig.info.description).toContain('monitoreo');
    expect(app.useGlobalFilters).toHaveBeenCalledTimes(1);
    expect(app.useGlobalPipes).toHaveBeenCalledTimes(1);
    expect(document.openapi).toBe('3.0.3');
    expect(document.security).toEqual([]);
    expect(schema).toHaveProperty('additionalProperties', false);
    expect(setup).toHaveBeenCalledWith('docs', app, document, {
      jsonDocumentUrl: 'docs-json',
    });
  });

  it('does not rewrite a referenced health schema', () => {
    const schema: Record<string, unknown> = {
      $ref: '#/components/schemas/HealthResponseDto',
    };
    const document = {
      components: { schemas: { HealthResponseDto: schema } },
      openapi: undefined as string | undefined,
      security: undefined as unknown[] | undefined,
    };
    jest
      .spyOn(SwaggerModule, 'createDocument')
      .mockReturnValue(document as never);
    jest.spyOn(SwaggerModule, 'setup').mockImplementation(() => undefined);
    const app = {
      use: jest.fn(),
      useGlobalFilters: jest.fn(),
      useGlobalInterceptors: jest.fn(),
      useGlobalPipes: jest.fn(),
    } as unknown as INestApplication;

    configureApp(app);

    expect(schema).not.toHaveProperty('additionalProperties');
  });
});
