import { Injectable, computed, signal } from '@angular/core';

export enum UserRole {
  Technician = 'Technician',
  Manager = 'Manager',
  Admin = 'Admin'
}

@Injectable({
  providedIn: 'root'
})
export class RoleService {
  private userRolesSignal = signal<UserRole[]>([]);

  readonly roles = this.userRolesSignal.asReadonly();
  readonly isAdmin = computed(() => this.userRolesSignal().includes(UserRole.Admin));
  readonly isManager = computed(() =>
    this.userRolesSignal().includes(UserRole.Manager) || this.isAdmin());
  readonly isTechnician = computed(() => this.userRolesSignal().length > 0);

  constructor() {
    this.updateRoles();
  }

  updateRoles(): void {
    const storedUser = localStorage.getItem('currentUser');
    if (!storedUser) {
      this.userRolesSignal.set([]);
      return;
    }

    try {
      const user = JSON.parse(storedUser) as { roles?: unknown };
      const roles = Array.isArray(user.roles)
        ? user.roles
            .filter((role): role is string => typeof role === 'string')
            .map(role => role.replace(/^BayCheck\./, '') as UserRole)
            .filter(role => Object.values(UserRole).includes(role))
        : [];
      this.userRolesSignal.set(roles);
    } catch {
      this.userRolesSignal.set([]);
    }
  }
}
