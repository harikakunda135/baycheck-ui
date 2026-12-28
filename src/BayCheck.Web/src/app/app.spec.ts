import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { App } from './app';
import { AuthService, BayCheckAccount } from './services/auth.service';

describe('App', () => {
  const authServiceMock = {
    isAuthenticated: signal(false),
    isDemoMode: signal(false),
    account: signal<BayCheckAccount | null>(null),
    displayName: signal(''),
    login: vi.fn(),
    enterDemo: vi.fn(),
    logout: vi.fn()
  };

  beforeEach(async () => {
    authServiceMock.isAuthenticated.set(false);
    authServiceMock.isDemoMode.set(false);
    authServiceMock.account.set(null);
    authServiceMock.displayName.set('');

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock }
      ],
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('renders the BayCheck logo on the public page', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const logo = compiled.querySelector('.public-brand img');
    expect(logo?.getAttribute('src')).toBe('baycheck-logo.svg');
    expect(logo?.getAttribute('alt')).toBe('BayCheck');
  });

  it('renders the BayCheck logo in the signed-in desktop and mobile navigation', () => {
    authServiceMock.isAuthenticated.set(true);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    for (const selector of ['.sidebar .brand img', '.mobile-brand img']) {
      expect(compiled.querySelector(selector)?.getAttribute('src')).toBe('baycheck-logo.svg');
      expect(compiled.querySelector(selector)?.getAttribute('alt')).toBe('BayCheck');
    }
  });

  it('offers Microsoft sign-in and demo mode', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Sign in with Microsoft');
    expect(compiled.textContent).toContain('Explore demo');
  });

  it('warns when demo mode is active', () => {
    authServiceMock.isAuthenticated.set(true);
    authServiceMock.isDemoMode.set(true);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.demo-banner')?.textContent).toContain('does not call the live API');
  });
});
