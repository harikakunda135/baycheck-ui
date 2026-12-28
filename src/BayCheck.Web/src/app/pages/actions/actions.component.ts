import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import {
  CorrectiveActionResponse,
  CorrectiveActionStatus,
  Severity,
  StoreResponse
} from '../../core/models';

@Component({
  selector: 'app-actions',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './actions.component.html',
  styleUrl: './actions.component.scss'
})
export class ActionsComponent implements OnInit {
  stores: StoreResponse[] = [];
  actions: CorrectiveActionResponse[] = [];
  selectedStoreId = '';
  selectedStatus = 'open';
  selectedSeverity = 'all';
  overdueOnly = false;
  loading = false;
  error: string | null = null;
  CorrectiveActionStatus = CorrectiveActionStatus;
  Severity = Severity;

  constructor(
    private readonly api: BayCheckApiService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.api.getStores().subscribe({
      next: stores => {
        this.stores = stores;
        const saved = sessionStorage.getItem('baycheck-current-store');
        this.selectedStoreId = stores.some(store => store.id === saved)
          ? saved!
          : stores[0]?.id ?? '';
        this.loadActions();
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load stores.';
        this.cdr.detectChanges();
      }
    });
  }

  loadActions(): void {
    if (!this.selectedStoreId) return;
    this.loading = true;
    this.error = null;
    this.api.getActions({
      storeId: this.selectedStoreId,
      status: this.selectedStatus === 'open'
        ? undefined
        : this.selectedStatus === 'all'
          ? undefined
          : Number(this.selectedStatus),
      severity: this.selectedSeverity === 'all' ? undefined : Number(this.selectedSeverity),
      overdue: this.overdueOnly
    }).subscribe({
      next: actions => {
        this.actions = this.selectedStatus === 'open'
          ? actions.filter(action => action.status !== CorrectiveActionStatus.Verified)
          : actions;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load corrective actions.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  changeStore(storeId: string): void {
    this.selectedStoreId = storeId;
    sessionStorage.setItem('baycheck-current-store', storeId);
    this.loadActions();
  }

  statusLabel(status: number): string {
    return CorrectiveActionStatus[status] ?? 'Unknown';
  }

  severityLabel(severity: number): string {
    return Severity[severity] ?? 'Unknown';
  }

  formatDate(value: string): string {
    return new Date(`${value}T00:00:00`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  isOverdue(action: CorrectiveActionResponse): boolean {
    return action.status !== CorrectiveActionStatus.Verified
      && action.dueDate < new Date().toISOString().slice(0, 10);
  }
}
