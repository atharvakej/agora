import type { SourceAdapter } from '../types';
import { hnetAdapter } from './hnet';
import { wikicfpAdapter } from './wikicfp';

/** Every enabled source. Add new adapters here; each runs in isolation. */
export const ADAPTERS: SourceAdapter[] = [wikicfpAdapter, hnetAdapter];
