import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import {
  InspectionResponse,
  InspectionStatus,
  StoreResponse,
  TemplateResponse
} from '../../core/models';

@Component({
  selector: 'app-inspections',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './inspections.component.html',
  styleUrl: './inspections.component.scss'
})
export class InspectionsComponent implements OnInit {
  stores: StoreResponse[] = [];
  templates: TemplateResponse[] = [];
  inspections: InspectionResponse[] = [];
  selectedStoreId = '';
  selectedTemplateId = '';
  statusFilter = 'all';
  showStart = false;
  loading = false;
  starting = false;
  error: string | null = null;
  InspectionStatus = InspectionStatus;

  constructor(
    private readonly api: BayCheckApiService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    forkJoin({
      stores: this.api.getStores(),
      templates: this.api.getTemplates()
    }).subscribe({
      next: ({ stores, templates }) => {
        this.stores = stores;
        this.templates = templates.filter(template =>
          template.isActive
          && template.versions.some(version => version.status === 1));
        const saved = sessionStorage.getItem('baycheck-current-store');
        this.selectedStoreId = stores.some(store => store.id === saved)
          ? saved!
          : stores[0]?.id ?? '';
        this.selectedTemplateId = this.templates[0]?.versions
          .find(version => version.status === 1)?.id ?? '';
        this.showStart = this.route.snapshot.queryParamMap.get('start') === 'true';
        this.loadInspections();
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load inspection options.';
        this.cdr.detectChanges();
      }
    });
  }

  loadInspections(): void {
    if (!this.selectedStoreId) return;
    this.loading = true;
    this.error = null;
    this.api.getInspections(this.selectedStoreId).subscribe({
      next: inspections => {
        this.inspections = inspections;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load inspections.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  changeStore(storeId: string): void {
    this.selectedStoreId = storeId;
    sessionStorage.setItem('baycheck-current-store', storeId);
    this.loadInspections();
  }

  startInspection(): void {
    if (!this.selectedStoreId || !this.selectedTemplateId || this.starting) return;
    this.starting = true;
    this.error = null;
    this.api.createInspection(this.selectedStoreId, this.selectedTemplateId).subscribe({
      next: inspection => {
        this.starting = false;
        void this.router.navigate(['/inspections', inspection.id]);
      },
      error: error => {
        this.error = error.message || 'Could not start the inspection.';
        this.starting = false;
        this.cdr.detectChanges();
      }
    });
  }

  visibleInspections(): InspectionResponse[] {
    return this.inspections.filter(inspection =>
      this.statusFilter === 'all' || inspection.status === Number(this.statusFilter));
  }

  failedCount(inspection: InspectionResponse): number {
    return inspection.answers.filter(answer => answer.passed === false).length;
  }

  statusLabel(status: number): string {
    return status === InspectionStatus.Submitted ? 'Submitted' : 'Draft';
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }
}
