import { ref } from "vue";

export function useReminderNotifications({
  request,
  taskApi,
  getAccessToken,
  showToast,
}) {
  const pushEnabled = ref(false);
  const backgroundPushAvailable = ref(false);
  const serviceWorkerRegistration = ref(null);
  const reminderPermission = ref(
    typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );
  let reminderTimer;
  let polling = false;

  async function restorePushState() {
    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      typeof Notification === "undefined"
    )
      return;
    try {
      serviceWorkerRegistration.value =
        await navigator.serviceWorker.register("/sw.js");
      const vapid = await request("/api/push/vapid-public-key");
      backgroundPushAvailable.value = Boolean(vapid.enabled && vapid.publicKey);
      if (
        !backgroundPushAvailable.value ||
        Notification.permission !== "granted"
      )
        return;
      const subscription = await getOrCreateSubscription(
        serviceWorkerRegistration.value,
        vapid.publicKey,
        false,
      );
      if (!subscription) return;
      await request("/api/push/subscriptions", {
        method: "POST",
        body: JSON.stringify(subscription.toJSON()),
      });
      pushEnabled.value = true;
    } catch (error) {
      pushEnabled.value = false;
      if (error.message !== "登录已过期，请重新登录") {
        showToast("后台提醒暂不可用；应用打开时会检查提醒");
      }
    }
  }

  async function enableNotifications() {
    if (typeof Notification === "undefined") {
      showToast("当前浏览器不支持桌面提醒");
      return;
    }
    const permission =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
    reminderPermission.value = permission;
    if (permission !== "granted") {
      showToast("未获得通知权限；应用打开时会显示提醒");
      startReminderPolling();
      return;
    }

    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        startReminderPolling();
        showToast("通知权限已开启；此浏览器仅支持应用打开时提醒");
        return;
      }
      serviceWorkerRegistration.value =
        serviceWorkerRegistration.value ||
        (await navigator.serviceWorker.register("/sw.js"));
      const vapid = await request("/api/push/vapid-public-key");
      backgroundPushAvailable.value = Boolean(vapid.enabled && vapid.publicKey);
      if (!backgroundPushAvailable.value) {
        pushEnabled.value = false;
        startReminderPolling();
        showToast("通知权限已开启；后台推送未配置，应用打开时可收到提醒");
        return;
      }
      const subscription = await getOrCreateSubscription(
        serviceWorkerRegistration.value,
        vapid.publicKey,
      );
      await request("/api/push/subscriptions", {
        method: "POST",
        body: JSON.stringify(subscription.toJSON()),
      });
      pushEnabled.value = true;
      clearInterval(reminderTimer);
      showToast("后台提醒已开启；关闭任务页后可接收，浏览器需保持后台运行");
    } catch (error) {
      pushEnabled.value = false;
      startReminderPolling();
      showToast(error.message || "后台推送设置失败；应用打开时仍可提醒");
    }
  }

  async function disableNotifications() {
    try {
      const subscription =
        await serviceWorkerRegistration.value?.pushManager.getSubscription();
      if (subscription) {
        await request("/api/push/subscriptions", {
          method: "DELETE",
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      pushEnabled.value = false;
      startReminderPolling();
      showToast("后台提醒已关闭；应用打开时仍会检查提醒");
    } catch (error) {
      showToast(error.message || "关闭后台提醒失败");
    }
  }

  async function presentReminder(task) {
    const message = "任务提醒：" + task.title;
    if (reminderPermission.value === "granted") {
      try {
        const body =
          task.title +
          (task.dueAt
            ? " · 截止 " + formatDateTime(task.dueAt)
            : task.startAt
              ? " · 开始 " + formatDateTime(task.startAt)
              : "");
        if (serviceWorkerRegistration.value?.showNotification) {
          await serviceWorkerRegistration.value.showNotification("任务提醒", {
            body,
            tag: "task-reminder-" + task.id,
            icon: "/favicon.svg",
          });
        } else {
          new Notification("任务提醒", {
            body,
            tag: "task-reminder-" + task.id,
          });
        }
        return true;
      } catch {
        // When desktop notifications are blocked by the browser, use the visible app toast as a fallback.
      }
    }
    if (document.visibilityState === "visible") {
      showToast(message);
      return true;
    }
    return false;
  }

  async function pollReminders() {
    if (!getAccessToken() || pushEnabled.value || polling) return;
    polling = true;
    try {
      const dueTasks = await taskApi.listDueReminders();
      for (const task of dueTasks) {
        if (!(await presentReminder(task))) continue;
        await taskApi.markReminderDelivered(task.id);
      }
    } catch (error) {
      if (error.message !== "登录已过期，请重新登录") {
        showToast(error.message || "检查任务提醒失败");
      }
    } finally {
      polling = false;
    }
  }

  function startReminderPolling() {
    clearInterval(reminderTimer);
    reminderPermission.value =
      typeof Notification === "undefined"
        ? "unsupported"
        : Notification.permission;
    if (!getAccessToken() || pushEnabled.value) return;
    pollReminders();
    reminderTimer = setInterval(pollReminders, 15000);
  }

  function stopReminderPolling() {
    clearInterval(reminderTimer);
    reminderTimer = undefined;
  }

  function urlBase64ToUint8Array(value) {
    const padding = "=".repeat((4 - (value.length % 4)) % 4);
    const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = window.atob(base64);
    return Uint8Array.from(raw, (character) => character.charCodeAt(0));
  }

  async function getOrCreateSubscription(
    registration,
    publicKey,
    createIfMissing = true,
  ) {
    let subscription = await registration.pushManager.getSubscription();
    const wasSubscribed = Boolean(subscription);
    if (subscription && !usesApplicationServerKey(subscription, publicKey)) {
      await request("/api/push/subscriptions", {
        method: "DELETE",
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      });
      await subscription.unsubscribe();
      subscription = null;
    }
    if (!subscription && (createIfMissing || wasSubscribed)) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    return subscription;
  }

  function usesApplicationServerKey(subscription, publicKey) {
    const configuredKey = subscription.options?.applicationServerKey;
    if (!configuredKey) return false;
    const actual = new Uint8Array(configuredKey);
    const expected = urlBase64ToUint8Array(publicKey);
    return (
      actual.length === expected.length &&
      actual.every((value, index) => value === expected[index])
    );
  }

  function formatDateTime(value) {
    if (!value) return "";
    return new Intl.DateTimeFormat("zh-CN", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(value));
  }

  return {
    pushEnabled,
    backgroundPushAvailable,
    serviceWorkerRegistration,
    reminderPermission,
    restorePushState,
    enableNotifications,
    disableNotifications,
    startReminderPolling,
    stopReminderPolling,
    pollReminders,
  };
}
