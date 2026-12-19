import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationService } from '../../services/notificationService';
import { useAuth } from '../../context/AuthContext';

export const notificationKeys = {
  all: ['notifications'] as const,
  list: (limit: number) => [...notificationKeys.all, 'list', limit] as const,
};

/**
 * One shared, polled notification feed. The sidebar badge, the bell menu and the
 * Notifications page all read it, so there is a single request every 30 s.
 * `window.dispatchEvent(new Event('notifications:refresh'))` forces a refetch.
 */
export const useNotifications = (limit = 50) => {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isAuthenticated) return;
    const onRefresh = () => queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    window.addEventListener('notifications:refresh', onRefresh);
    window.addEventListener('focus', onRefresh);
    return () => {
      window.removeEventListener('notifications:refresh', onRefresh);
      window.removeEventListener('focus', onRefresh);
    };
  }, [isAuthenticated, queryClient]);

  return useQuery({
    queryKey: notificationKeys.list(limit),
    queryFn: () => notificationService.getNotifications(limit),
    enabled: isAuthenticated,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
};

export const useMarkNotificationRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => notificationService.markAsRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
};

export const useMarkAllNotificationsRead = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => notificationService.markAllAsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
};
