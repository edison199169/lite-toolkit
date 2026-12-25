import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { PropType } from 'vue';
import { createStudio } from 'lite-toolkit-studio';
import type { StudioInstance, StudioOptions } from 'lite-toolkit-studio';

export const LiteStudio = defineComponent({
  name: 'LiteStudio',
  props: {
    title: String,
    subtitle: String,
    githubUrl: String,
    theme: String as PropType<StudioOptions['theme']>,
    plugins: Array as PropType<StudioOptions['plugins']>,
    concurrency: Number,
    defaultOptions: Object as PropType<StudioOptions['defaultOptions']>,
    showGitHub: { type: Boolean, default: undefined },
    zipName: String
  },
  emits: ['ready'],
  setup(props, { emit, expose }) {
    const host = ref<HTMLDivElement | null>(null);
    let studio: StudioInstance | null = null;

    onMounted(() => {
      if (!host.value) return;
      studio = createStudio(host.value, { ...props });
      emit('ready', studio);
    });

    watch(() => props.theme, theme => studio?.setTheme(theme ?? 'dark'));
    onBeforeUnmount(() => studio?.destroy());

    expose({
      addFiles: (files: File[] | FileList) => studio?.addFiles(files),
      processAll: () => studio?.processAll(),
      clear: () => studio?.clear(),
      getJobs: () => studio?.getJobs() ?? []
    });

    return () => h('div', { ref: host, style: { minHeight: '100vh' } });
  }
});

export function useImageCompressor() {
  const jobs = ref<ReturnType<StudioInstance['getJobs']>>([]);
  const studio = ref<StudioInstance | null>(null);

  return {
    jobs,
    bind: (instance: StudioInstance) => {
      studio.value = instance;
      jobs.value = instance.getJobs();
    },
    addFiles: (files: File[] | FileList) => studio.value?.addFiles(files),
    processAll: () => studio.value?.processAll(),
    clear: () => studio.value?.clear()
  };
}

export * from 'lite-toolkit-studio';
