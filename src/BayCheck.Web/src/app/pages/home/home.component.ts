import { ChangeDetectorRef, Component, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { AppIconComponent } from '../../components/app-icon/app-icon.component';
import { AuthService } from '../../services/auth.service';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import {
  DashboardActionResponse,
  DashboardSummaryResponse,
  Severity,
  StoreResponse
} from '../../core/models';
import { LandingComponent } from './landing.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink, AppIconComponent, LandingComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss'
})
export class HomeComponent {
  stores: StoreResponse[] = [];
  selectedStoreId = '';
  summary: DashboardSummaryResponse | null = null;
  overdueActions: DashboardActionResponse[] = [];
  loading = false;
  error: string | null = null;
  Severity = Severity;
  private request?: Subscription;

  constructor(
    public authService: AuthService,
    private readonly api: BayCheckApiService,
    private readonly cdr: ChangeDetectorRef
  ) {
    effect(onCleanup => {
      if (authService.isAuthenticated()) {
        this.loadStores();
        onCleanup(() => this.request?.unsubscribe());
      } else {
        this.reset();
      }
    });
  }

  enterDemo(): void {
    this.authService.enterDemo();
  }

  login(): void {
    this.authService.login();
  }

  selectStore(storeId: string): void {
    this.selectedStoreId = storeId;
    sessionStorage.setItem('baycheck-current-store', storeId);
    this.loadDashboard();
  }

  loadDashboard(): void {
    if (!this.selectedStoreId) return;
    this.request?.unsubscribe();
    this.loading = true;
    this.error = null;
    this.request = forkJoin({
      summary: this.api.getDashboard(this.selectedStoreId),
      overdue: this.api.getOverdueActions(this.selectedStoreId)
    }).subscribe({
      next: ({ summary, overdue }) => {
        this.summary = summary;
        this.overdueActions = overdue;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load the safety dashboard.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  severityLabel(severity: number): string {
    return Severity[severity] ?? 'Unknown';
  }

  formatDate(value: string): string {
    return new Date(`${value}T00:00:00`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric'
    });
  }

  private loadStores(): void {
    this.loading = true;
    this.request = this.api.getStores().subscribe({
      next: stores => {
        this.stores = stores;
        const saved = sessionStorage.getItem('baycheck-current-store');
        this.selectedStoreId = stores.some(store => store.id === saved)
          ? saved!
          : stores[0]?.id ?? '';
        this.loadDashboard();
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load your stores.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private reset(): void {
    this.request?.unsubscribe();
    this.stores = [];
    this.selectedStoreId = '';
    this.summary = null;
    this.overdueActions = [];
    this.loading = false;
    this.error = null;
  }
}
