import { ApplicationInfoService } from '../../../src/health/application-info.service';

describe('ApplicationInfoService', () => {
  it('returns only the public application name and version', () => {
    const service = new ApplicationInfoService();

    expect(service.getInfo()).toEqual({
      name: 'Football Player Market API',
      version: '1.0.0',
    });
  });
});
