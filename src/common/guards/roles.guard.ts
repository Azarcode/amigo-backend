import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { REQUIRE_FEATURE_KEY } from '../decorators/require-feature.decorator.js';
import { FeatureKey, hasAnyFeatureAccess } from '../constants/features.js';
import { Role } from '../../modules/users/domain/enums/role.enum.js';
import { SafeUser } from '../../modules/users/domain/entities/user.entity.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredFeatures = this.reflector.getAllAndOverride<FeatureKey[]>(
      REQUIRE_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest();
    const user = request.user as SafeUser | undefined;

    if (user?.role === Role.SUPER_ADMIN) {
      return true;
    }

    if (requiredRoles && requiredRoles.length > 0) {
      if (!user || !user.role) {
        throw new ForbiddenException('Access denied: user authentication or role is missing');
      }

      const hasRole = requiredRoles.includes(user.role);
      if (!hasRole) {
        throw new ForbiddenException(
          `Access denied: required role in [${requiredRoles.join(', ')}], but current role is ${user.role}`,
        );
      }
    }

    if (requiredFeatures && requiredFeatures.length > 0) {
      if (!user || !user.role) {
        throw new ForbiddenException('Access denied: user authentication or role is missing');
      }
      if (!hasAnyFeatureAccess(user, requiredFeatures)) {
        throw new ForbiddenException(
          'Access denied: you do not have permission to access this feature',
        );
      }
    }

    return true;
  }
}
