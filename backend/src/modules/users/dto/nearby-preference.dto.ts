import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

const trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/**
 * PUT /users/me/nearby-preference — the shopper's saved Nearby search
 * area. Two mutually exclusive modes:
 *
 *  - 'radius': lat + lng + radiusKm (city-level or wider distance
 *    searches; radius 1–500 km).
 *  - 'states': an explicit list of states — state-level plus any
 *    neighbouring states the shopper chose (never auto-added).
 *
 * `source` records how the area was chosen: 'manual' picks persist and
 * are never overwritten by an 'auto' geolocation suggestion.
 * `label` is the human-readable area name shown in the UI
 * ("Warri, Delta" or "Delta + Rivers").
 */
export class NearbyPreferenceDto {
  @IsIn(['radius', 'states'])
  mode!: 'radius' | 'states';

  @IsString()
  @MaxLength(160)
  @trim()
  label!: string;

  @IsIn(['manual', 'auto'])
  source!: 'manual' | 'auto';

  // ── radius mode ────────────────────────────────────────────────
  @ValidateIf((o: NearbyPreferenceDto) => o.mode === 'radius')
  @Type(() => Number)
  @IsNumber()
  @IsLatitude()
  lat?: number;

  @ValidateIf((o: NearbyPreferenceDto) => o.mode === 'radius')
  @Type(() => Number)
  @IsNumber()
  @IsLongitude()
  lng?: number;

  @ValidateIf((o: NearbyPreferenceDto) => o.mode === 'radius')
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(500)
  radiusKm?: number;

  // ── states mode ────────────────────────────────────────────────
  @ValidateIf((o: NearbyPreferenceDto) => o.mode === 'states')
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  states?: string[];
}
