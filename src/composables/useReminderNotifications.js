import { nextTick, onUnmounted, reactive, ref } from "vue";
import { saveStrongReminderSettingsForWorker } from "../utils/strongReminderStorage.js";

const STRONG_REMINDER_STORAGE_KEY = "xuxu:strong-reminder-settings";
const DEFAULT_STRONG_REMINDER_SETTINGS = Object.freeze({
  screenShake: false,
  redFrame: false,
  persistentNotification: false,
});

export function useReminderNotifications({
  request,
  taskApi,
  getAccessToken,
  showToast,
}) {
  const pushEnabled = ref(false);
  const backgroundPushAvailable = ref(false);
  const pushConfigChecked = ref(false);
  const pushTestSending = ref(false);
  const permissionHelpOpen = ref(false);
  const pushSetupHelpOpen = ref(false);
  const pushBackendHelpOpen = ref(false);
  const strongReminderSettings = reactive(readStrongReminderSettings());
  const activeStrongReminder = ref(null);
  const screenShakeActive = ref(false);
  const serviceWorkerRegistration = ref(null);
  const reminderPermission = ref(
    typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );
  let reminderTimer;
  let shakeTimer;
  let polling = false;

  function readStrongReminderSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STRONG_REMINDER_STORAGE_KEY) || "{}");
      return { ...DEFAULT_STRONG_REMINDER_SETTINGS, ...saved };
    } catch {
      return { ...DEFAULT_STRONG_REMINDER_SETTINGS };
    }
  }

  function saveStrongReminderSettings() {
    const settings = { ...strongReminderSettings };
    try {
      localStorage.setItem(STRONG_REMINDER_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      showToast("浏览器未能保存提醒设置");
      return;
    }
    saveStrongReminderSettingsForWorker(settings).catch(() => {
      showToast("提醒设置已保存；浏览器后台存储暂不可用");
    });
  }

  function dismissStrongReminder() {
    activeStrongReminder.value = null;
    screenShakeActive.value = false;
    clearTimeout(shakeTimer);
  }

  function showStrongReminder(task) {
    if (document.visibilityState !== "visible") return;
    if (!strongReminderSettings.screenShake && !strongReminderSettings.redFrame) return;
    activeStrongReminder.value = {
      title: task.title || "任务提醒",
      body: task.body || "现在是处理这项任务的时间。",
    };
    if (strongReminderSettings.screenShake) {
      clearTimeout(shakeTimer);
      screenShakeActive.value = false;
      nextTick(() => { screenShakeActive.value = true; });
      shakeTimer = setTimeout(() => { screenShakeActive.value = false; }, 1500);
    }
  }

  function previewStrongReminder() {
    if (!strongReminderSettings.screenShake && !strongReminderSettings.redFrame) {
      showToast("请先开启屏幕抖动或红色边框，再预览效果");
      return false;
    }
    showStrongReminder({
      title: "强提醒效果预览",
      body: "这是预览效果，不会创建或修改任务。",
    });
    return true;
  }

  function handleWorkerMessage(event) {
    if (event.data?.type !== "task-reminder-push") return;
    const payload = event.data.payload || {};
    showStrongReminder({
      title: payload.taskTitle || payload.title,
      body: formatReminderText(payload.body || "现在是处理这项任务的时间。"),
    });
  }

  function formatReminderText(value) {
    return String(value).replace(/(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?/g,
      (_match, _year, month, day, hour, minute) =>
        Number(month) + "月" + Number(day) + "日 " + String(hour).padStart(2, "0") + ":" + minute);
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", handleWorkerMessage);
  }
  saveStrongReminderSettingsForWorker({ ...strongReminderSettings }).catch(() => {});
  onUnmounted(() => {
    clearTimeout(shakeTimer);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.removeEventListener("message", handleWorkerMessage);
    }
  });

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
      pushConfigChecked.value = true;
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
    if (Notification.permission === "denied") {
      reminderPermission.value = "denied";
      permissionHelpOpen.value = true;
      startReminderPolling();
      return;
    }
    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
    reminderPermission.value = permission;
    if (permission !== "granted") {
      permissionHelpOpen.value = true;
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
      pushConfigChecked.value = true;
      if (!backgroundPushAvailable.value) {
        pushEnabled.value = false;
        startReminderPolling();
        pushBackendHelpOpen.value = true;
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
      const errorMessage = String(error?.message || error || "");
      if (
        /registration failed.*permission denied|permission denied/i.test(
          errorMessage,
        )
      ) {
        pushSetupHelpOpen.value = true;
        return;
      }
      showToast("后台提醒设置失败；请退出无痕模式或检查浏览器权限，页面打开时仍会检查提醒");
    }
  }

  async function recheckNotificationPermission() {
    if (typeof Notification === "undefined") {
      permissionHelpOpen.value = false;
      showToast("当前浏览器不支持桌面通知");
      return;
    }
    reminderPermission.value = Notification.permission;
    if (Notification.permission === "granted") {
      permissionHelpOpen.value = false;
      await enableNotifications();
      return;
    }
    showToast("权限仍未开启，请先在浏览器的网站设置中选择“允许”");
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

  async function sendTestNotification() {
    if (!pushEnabled.value || pushTestSending.value) return;
    pushTestSending.value = true;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 18000);
    const testId = crypto.randomUUID();
    let acknowledgement;
    try {
      const subscription = await serviceWorkerRegistration.value?.pushManager.getSubscription();
      if (!subscription) throw new Error("当前浏览器订阅已失效，请重新开启后台提醒");
      acknowledgement = waitForTestNotification(testId);
      await request("/api/push/test", {
        method: "POST",
        body: JSON.stringify({ endpoint: subscription.endpoint, testId }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const result = await acknowledgement.promise;
      if (result === true) {
        showToast("当前浏览器已收到测试推送；通知已交给系统显示");
      } else if (result === false) {
        showToast("浏览器收到推送，但无法显示通知；请检查系统通知权限");
      } else {
        showToast("推送服务已接受消息，但当前浏览器没有回执；请检查浏览器通知和网络");
      }
    } catch (error) {
      acknowledgement?.cancel();
      showToast(controller.signal.aborted
        ? "后端连接推送服务超时；请检查本机代理和后端日志"
        : error.message || "测试推送失败；请检查后台服务和浏览器订阅");
    } finally {
      clearTimeout(timeoutId);
      pushTestSending.value = false;
    }
  }

  function waitForTestNotification(testId) {
    let timeoutId;
    let settled = false;
    let resolveResult;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      navigator.serviceWorker.removeEventListener("message", handleMessage);
      resolveResult(result);
    };
    const handleMessage = (event) => {
      if (event.data?.type === "push-test-result" && event.data.testId === testId) {
        finish(Boolean(event.data.shown));
      }
    };
    const promise = new Promise((resolve) => {
      resolveResult = resolve;
      navigator.serviceWorker.addEventListener("message", handleMessage);
      timeoutId = setTimeout(() => finish(null), 10000);
    });
    return {
      promise,
      cancel: () => finish(null),
    };
  }

  async function presentReminder(task) {
    const message = "任务提醒：" + task.title;
    showStrongReminder({
      title: task.title,
      body: task.dueAt
        ? "截止 " + formatDateTime(task.dueAt)
        : task.startAt
          ? "开始 " + formatDateTime(task.startAt)
          : "现在是处理这项任务的时间。",
    });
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
            requireInteraction: strongReminderSettings.persistentNotification,
          });
        } else {
          new Notification("任务提醒", {
            body,
            tag: "task-reminder-" + task.id,
            requireInteraction: strongReminderSettings.persistentNotification,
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
    if (!getAccessToken() || polling) return;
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
    if (!getAccessToken()) return;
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
    pushConfigChecked,
    pushTestSending,
    permissionHelpOpen,
    pushSetupHelpOpen,
    pushBackendHelpOpen,
    strongReminderSettings,
    activeStrongReminder,
    screenShakeActive,
    serviceWorkerRegistration,
    reminderPermission,
    restorePushState,
    enableNotifications,
    recheckNotificationPermission,
    disableNotifications,
    sendTestNotification,
    saveStrongReminderSettings,
    dismissStrongReminder,
    previewStrongReminder,
    startReminderPolling,
    stopReminderPolling,
    pollReminders,
  };
}
