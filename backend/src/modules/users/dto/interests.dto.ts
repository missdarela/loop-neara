import { ArrayMaxSize, IsArray, IsString } from 'class-validator';

/**
 * PUT /users/me/interests — replace-set of shopper category interests.
 * Category ids must reference active ROOT categories; the service
 * validates membership and rejects anything else.
 */
export class UpdateInterestsDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  categoryIds: string[];
}
