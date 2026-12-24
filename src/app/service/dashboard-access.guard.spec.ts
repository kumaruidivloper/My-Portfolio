import { Router, UrlTree } from '@angular/router';
import { environment } from '../../environments/environment';
import { DashboardAccessGuard } from './dashboard-access.guard';

describe('DashboardAccessGuard', () => {
  let guard: DashboardAccessGuard;
  let redirect: UrlTree;
  let originalProduction: boolean;

  beforeEach(() => {
    originalProduction = environment.production;
    redirect = new UrlTree();
    const router = jasmine.createSpyObj<Router>('Router', ['parseUrl']);
    router.parseUrl.and.returnValue(redirect);
    guard = new DashboardAccessGuard(router);
  });

  afterEach(() => {
    environment.production = originalProduction;
  });

  it('allows direct access in development', () => {
    environment.production = false;

    expect(guard.canMatch({ path: 'dashboard' }, [])).toBeTrue();
    expect(guard.canMatch({ path: 'my-access' }, [])).toBeTrue();
    expect(guard.canMatch({ path: 'spend-tracker' }, [])).toBeTrue();
    expect(guard.canMatch({ path: 'dream-home' }, [])).toBeTrue();
  });

  it('requires and consumes a matching Dream Home grant in production', () => {
    environment.production = true;
    expect(guard.canMatch({ path: 'dream-home' }, [])).toBe(redirect);
    guard.grantOneTimeAccess('dream-home');
    expect(guard.canMatch({ path: 'dream-home' }, [])).toBeTrue();
    expect(guard.canMatch({ path: 'dream-home' }, [])).toBe(redirect);
  });

  it('requires a matching one-time grant for spend tracker in production', () => {
    environment.production = true;
    expect(guard.canMatch({ path: 'spend-tracker' }, [])).toBe(redirect);
    guard.grantOneTimeAccess('spend-tracker');
    expect(guard.canMatch({ path: 'spend-tracker' }, [])).toBeTrue();
    expect(guard.canMatch({ path: 'spend-tracker' }, [])).toBe(redirect);
  });

  it('consumes a production grant after one matching navigation', () => {
    environment.production = true;
    guard.grantOneTimeAccess('my-access');

    expect(guard.canMatch({ path: 'my-access' }, [])).toBeTrue();
    expect(guard.canMatch({ path: 'my-access' }, [])).toBe(redirect);
  });

  it('rejects a mismatched destination and consumes the grant', () => {
    environment.production = true;
    guard.grantOneTimeAccess();

    expect(guard.canMatch({ path: 'my-access' }, [])).toBe(redirect);
    expect(guard.canMatch({ path: 'dashboard' }, [])).toBe(redirect);
  });
});
