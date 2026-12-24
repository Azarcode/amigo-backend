import { SetMetadata } from '@nestjs/common';
import type { FeatureKey } from '../constants/features.js';

export const REQUIRE_FEATURE_KEY = 'require_feature';
export const RequireFeature = (...features: FeatureKey[]) =>
  SetMetadata(REQUIRE_FEATURE_KEY, features);
