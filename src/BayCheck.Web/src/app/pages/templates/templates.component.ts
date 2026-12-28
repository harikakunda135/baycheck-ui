import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BayCheckApiService } from '../../services/baycheck-api.service';
import { Severity, TemplateResponse, TemplateVersionStatus } from '../../core/models';

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './templates.component.html',
  styleUrl: './templates.component.scss'
})
export class TemplatesComponent implements OnInit {
  templates: TemplateResponse[] = [];
  loading = true;
  error: string | null = null;
  TemplateVersionStatus = TemplateVersionStatus;
  Severity = Severity;

  constructor(
    private readonly api: BayCheckApiService,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.api.getTemplates().subscribe({
      next: templates => {
        this.templates = templates;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.error = error.message || 'Could not load inspection templates.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  severityLabel(severity: number): string {
    return Severity[severity] ?? 'Unknown';
  }

  statusLabel(status: number): string {
    return TemplateVersionStatus[status] ?? 'Unknown';
  }
}
