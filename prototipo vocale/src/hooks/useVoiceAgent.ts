import { useVoiceAgentContext, type VoiceAgentContextValue } from '../context/VoiceAgentContext';

export type UseVoiceAgentReturn = VoiceAgentContextValue;

/**
 * Thin compatibility hook delegating to the unified global VoiceAgentProvider.
 */
export function useVoiceAgent(): VoiceAgentContextValue {
  return useVoiceAgentContext();
}
