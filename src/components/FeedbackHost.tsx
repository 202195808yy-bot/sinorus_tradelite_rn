import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { THEME } from '../theme/theme';

export type FeedbackTone = 'success' | 'info' | 'warning' | 'error';

export interface DialogButton {
  text: string;
  style?: 'primary' | 'secondary' | 'danger' | 'cancel';
  onPress?: () => void;
}

export interface DialogConfig {
  tone?: FeedbackTone;
  title: string;
  message: string;
  quote?: string;
  buttons?: DialogButton[];
}

export interface SheetOption {
  label: string;
  subLabel?: string;
  tone?: 'default' | 'danger';
  onPress: () => void;
}

export interface SheetConfig {
  title: string;
  subtitle?: string;
  cancelText?: string;
  options: SheetOption[];
}

interface ToastState {
  id: number;
  tone: FeedbackTone;
  title: string;
  subtitle?: string;
}

const TONE_STYLE: Record<FeedbackTone, { color: string; bg: string; border: string; icon: string }> = {
  success: { color: THEME.colors.success, bg: THEME.colors.successBg, border: '#BBF7D0', icon: '✓' },
  info: { color: THEME.colors.primary, bg: THEME.colors.highlightBg, border: THEME.colors.highlightBorder, icon: 'ℹ' },
  warning: { color: THEME.colors.warning, bg: THEME.colors.warningBg, border: '#FDE68A', icon: '🔔' },
  error: { color: THEME.colors.error, bg: THEME.colors.errorBg, border: '#FECACA', icon: '!' },
};

type Listener = {
  toast: (tone: FeedbackTone, title: string, subtitle?: string) => void;
  dialog: (cfg: DialogConfig) => void;
  sheet: (cfg: SheetConfig) => void;
};

let activeListener: Listener | null = null;

export const feedback = {
  toast(tone: FeedbackTone, title: string, subtitle?: string) {
    activeListener?.toast(tone, title, subtitle);
  },
  dialog(cfg: DialogConfig) {
    activeListener?.dialog(cfg);
  },
  sheet(cfg: SheetConfig) {
    activeListener?.sheet(cfg);
  },
};

export const FeedbackHost: React.FC = () => {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [sheet, setSheet] = useState<SheetConfig | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    activeListener = {
      toast: (tone, title, subtitle) => {
        if (timer) clearTimeout(timer);
        setToast({ id: Date.now(), tone, title, subtitle });
        timer = setTimeout(() => setToast(null), 2800);
      },
      dialog: (cfg) => setDialog(cfg),
      sheet: (cfg) => setSheet(cfg),
    };
    return () => {
      if (timer) clearTimeout(timer);
      activeListener = null;
    };
  }, []);

  const dTone = TONE_STYLE[dialog?.tone || 'info'];
  const tTone = toast ? TONE_STYLE[toast.tone] : null;

  return (
    <>
      {/* 1. Floating Branded Top Toast */}
      {toast && tTone && (
        <View pointerEvents="box-none" style={styles.toastAnchor}>
          <Pressable
            style={[styles.toastBox, { backgroundColor: tTone.bg, borderColor: tTone.border }]}
            onPress={() => setToast(null)}
          >
            <View style={[styles.toastIconCircle, { backgroundColor: tTone.color }]}>
              <Text style={styles.toastIconText}>{tTone.icon}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.toastTitle, { color: tTone.color }]}>{toast.title}</Text>
              {Boolean(toast.subtitle) && (
                <Text style={styles.toastSub} numberOfLines={2}>
                  {toast.subtitle}
                </Text>
              )}
            </View>
          </Pressable>
        </View>
      )}

      {/* 2. Branded MD3 Dialog Modal */}
      <Modal visible={Boolean(dialog)} transparent animationType="fade" onRequestClose={() => setDialog(null)}>
        <View style={styles.backdrop}>
          <View style={styles.dialogCard}>
            {dialog && (
              <>
                <View style={[styles.dialogHero, { backgroundColor: dTone.bg }]}>
                  <View style={[styles.dialogIconCircle, { backgroundColor: dTone.color }]}>
                    <Text style={styles.dialogIconText}>{dTone.icon}</Text>
                  </View>
                  <Text style={[styles.dialogTitle, { color: dTone.color }]}>{dialog.title}</Text>
                </View>

                <View style={styles.dialogBody}>
                  <Text style={styles.dialogMsg}>{dialog.message}</Text>
                  {Boolean(dialog.quote) && (
                    <View style={styles.quoteBox}>
                      <Text style={styles.quoteText}>{dialog.quote}</Text>
                    </View>
                  )}

                  <View style={styles.dialogBtnRow}>
                    {(dialog.buttons && dialog.buttons.length > 0
                      ? dialog.buttons
                      : [{ text: 'OK', style: 'primary' as const }]
                    ).map((btn, idx) => {
                      const isCancel = btn.style === 'cancel';
                      const isSecondary = btn.style === 'secondary';
                      const isDanger = btn.style === 'danger';
                      return (
                        <Pressable
                          key={`${btn.text}-${idx}`}
                          style={[
                            styles.dialogBtn,
                            isCancel
                              ? styles.dialogBtnCancel
                              : isSecondary
                              ? styles.dialogBtnSecondary
                              : isDanger
                              ? { backgroundColor: THEME.colors.error }
                              : { backgroundColor: dTone.color },
                          ]}
                          onPress={() => {
                            const cb = btn.onPress;
                            setDialog(null);
                            cb?.();
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            style={[
                              styles.dialogBtnText,
                              isCancel && { color: THEME.colors.textSecondary },
                              isSecondary && { color: THEME.colors.primary },
                            ]}
                          >
                            {btn.text}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* 3. Branded Bottom Action Sheet */}
      <Modal visible={Boolean(sheet)} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setSheet(null)}>
          <Pressable style={styles.sheetCard} onPress={() => {}}>
            {sheet && (
              <>
                <View style={styles.sheetHandle} />
                <Text style={styles.sheetTitle}>{sheet.title}</Text>
                {Boolean(sheet.subtitle) && <Text style={styles.sheetSub}>{sheet.subtitle}</Text>}

                <View style={{ gap: 8, marginTop: 8 }}>
                  {sheet.options.map((opt, idx) => (
                    <Pressable
                      key={`${opt.label}-${idx}`}
                      style={[
                        styles.sheetOpt,
                        opt.tone === 'danger' && { backgroundColor: THEME.colors.errorBg, borderColor: '#FECACA' },
                      ]}
                      onPress={() => {
                        const cb = opt.onPress;
                        setSheet(null);
                        cb();
                      }}
                    >
                      <Text
                        style={[
                          styles.sheetOptTitle,
                          opt.tone === 'danger' && { color: THEME.colors.error },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {Boolean(opt.subLabel) && <Text style={styles.sheetOptSub}>{opt.subLabel}</Text>}
                    </Pressable>
                  ))}
                </View>

                <Pressable style={styles.sheetCancel} onPress={() => setSheet(null)}>
                  <Text style={styles.sheetCancelText}>{sheet.cancelText || '取消'}</Text>
                </Pressable>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  toastAnchor: {
    position: 'absolute',
    top: 52,
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  toastBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.2,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    elevation: 8,
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  toastIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastIconText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  toastTitle: { fontSize: 13.5, fontWeight: '800' },
  toastSub: { fontSize: 11.5, color: THEME.colors.textSecondary, marginTop: 1 },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: THEME.colors.surface,
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 14,
  },
  dialogHero: {
    paddingHorizontal: 18,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dialogIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogIconText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  dialogTitle: { fontSize: 15.5, fontWeight: '800', flex: 1 },
  dialogBody: { padding: 18, gap: 12 },
  dialogMsg: { fontSize: 13.5, lineHeight: 20, color: THEME.colors.text },
  quoteBox: {
    backgroundColor: THEME.colors.background,
    borderLeftWidth: 3,
    borderLeftColor: THEME.colors.primary,
    borderRadius: 8,
    padding: 10,
  },
  quoteText: { fontSize: 12, lineHeight: 18, color: THEME.colors.textSecondary },
  dialogBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  dialogBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  dialogBtnCancel: {
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  dialogBtnSecondary: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
  },
  dialogBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800', textAlign: 'center' },

  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: THEME.colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 4,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: THEME.colors.border,
    alignSelf: 'center',
    marginBottom: 8,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: THEME.colors.text },
  sheetSub: { fontSize: 12.5, color: THEME.colors.textSecondary },
  sheetOpt: {
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sheetOptTitle: { fontSize: 14, fontWeight: '700', color: THEME.colors.text },
  sheetOptSub: { fontSize: 11.5, color: THEME.colors.textSecondary, marginTop: 2 },
  sheetCancel: {
    marginTop: 10,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: THEME.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCancelText: { fontSize: 14, fontWeight: '700', color: THEME.colors.textSecondary },
});
