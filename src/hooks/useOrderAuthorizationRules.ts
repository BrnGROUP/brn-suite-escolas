import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabaseClient';
import {
    CustomOrderAuthorizationRule,
    ORDER_TEXT_SETTINGS_KEY,
} from '../lib/orderAuthorizationText';

const EMPTY_RULES: CustomOrderAuthorizationRule[] = [];

export const useOrderAuthorizationRules = () => {
    const { data: customRules = EMPTY_RULES, isLoading } = useQuery<CustomOrderAuthorizationRule[]>({
        queryKey: [ORDER_TEXT_SETTINGS_KEY],
        queryFn: async () => {
            const { data, error } = await supabase
                .from('system_settings')
                .select('value')
                .eq('key', ORDER_TEXT_SETTINGS_KEY)
                .maybeSingle();

            if (error || !data?.value) return [];
            return Array.isArray(data.value) ? (data.value as CustomOrderAuthorizationRule[]) : [];
        },
        staleTime: 1000 * 60 * 5,
    });

    return { customRules, isLoading };
};
