import { localRepository } from './local-repository';
import type { CommerceRepository } from './types';

export const repository: CommerceRepository = localRepository;

export type { CommerceRepository, PromptPaySession } from './types';
