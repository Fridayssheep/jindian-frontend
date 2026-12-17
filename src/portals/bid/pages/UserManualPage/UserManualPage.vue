<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { AnnotationMode, getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask, type PDFDocumentProxy } from 'pdfjs-dist'
import { EventBus, PDFViewer } from 'pdfjs-dist/web/pdf_viewer.mjs'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?worker&url'
import pdfViewerCss from 'pdfjs-dist/web/pdf_viewer.css?inline'
import ActionButton from '../../../../shared/components/ActionButton/ActionButton.vue'
import manualPdf from '../../assets/manuals/jindian-user-manual.pdf?url'
import manualZip from '../../assets/manuals/jindian-user-manual.zip?url'
import { manualContents, type ManualSection } from './manualContents'

const manualTitle = '今典工程管理系统用户使用手册'
const headingsInReverseOrder = [...manualContents].reverse()
const viewerContainer = ref<HTMLDivElement | null>(null)
const state = ref<'loading' | 'ready' | 'error'>('loading')
const currentPage = ref(1)
const pageCount = ref(0)
const activeSection = shallowRef<ManualSection>()
const lifetime = new AbortController()
// PDF.js 的查看器在 setDocument(null) 时解除当前文档及其事件监听。
type ManualViewer = Omit<PDFViewer, 'setDocument'> & { setDocument(document: PDFDocumentProxy | null): void }
let viewer: ManualViewer | undefined
let loadingTask: PDFDocumentLoadingTask | undefined
let widthObserver: ResizeObserver | undefined

async function loadManual() {
  state.value = 'loading'
  currentPage.value = 1
  pageCount.value = 0
  activeSection.value = undefined
  viewer?.setDocument(null)
  try {
    await loadingTask?.destroy()
    if (lifetime.signal.aborted || !viewer) return
    loadingTask = getDocument({ url: manualPdf, isEvalSupported: false, useWasm: false })
    const pdf = await loadingTask.promise
    await pdf.getPage(1)
    if (lifetime.signal.aborted) return
    pageCount.value = pdf.numPages
    viewer.setDocument(pdf)
  } catch {
    if (!lifetime.signal.aborted) state.value = 'error'
  }
}

function openSection(section: ManualSection) {
  const [, , pageNumber, top] = section
  activeSection.value = section
  viewer?.scrollPageIntoView({
    pageNumber,
    destArray: [null, { name: 'XYZ' }, null, top, null],
    ignoreDestinationZoom: true,
  })
}

onMounted(() => {
  const container = viewerContainer.value
  if (!container) return
  // PDF.js 的样式包含与门户同名的侧栏等选择器，限定在阅读器内部。
  const readerRoot = container.attachShadow({ mode: 'open' })
  const readerStyle = document.createElement('style')
  readerStyle.textContent = pdfViewerCss.replaceAll(':root', ':host')
  const pages = document.createElement('div')
  pages.className = 'pdfViewer'
  readerRoot.append(readerStyle, pages)

  GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const eventBus = new EventBus()
  const options = {
    container,
    viewer: pages,
    eventBus,
    abortSignal: lifetime.signal,
    annotationMode: AnnotationMode.DISABLE,
    enableAutoLinking: false,
  }
  viewer = new PDFViewer(options)
  let previousWidth = container.clientWidth
  widthObserver = new ResizeObserver(() => {
    const width = container.clientWidth
    if (width === previousWidth) return
    previousWidth = width
    if (viewer?.pagesCount) viewer.currentScaleValue = 'auto'
  })
  widthObserver.observe(container)
  eventBus.on('pagesinit', () => {
    if (viewer) viewer.currentScaleValue = 'auto'
  }, { signal: lifetime.signal })
  eventBus.on('pagerendered', ({ error }: { error?: Error }) => {
    if (error || state.value === 'loading') state.value = error ? 'error' : 'ready'
  }, { signal: lifetime.signal })
  eventBus.on('updateviewarea', ({ location }: { location: { pageNumber: number, top: number } }) => {
    currentPage.value = location.pageNumber
    activeSection.value = headingsInReverseOrder.find(([, , page, top]) =>
      page < location.pageNumber || (page === location.pageNumber && top + 2 >= location.top),
    )
  }, { signal: lifetime.signal })
  void loadManual()
})

onBeforeUnmount(() => {
  widthObserver?.disconnect()
  viewer?.setDocument(null)
  lifetime.abort()
  void loadingTask?.destroy().catch(() => undefined)
})
</script>

<template>
  <section class="panel user-manual-page">
    <header class="manual-header">
      <h1>{{ manualTitle }}</h1>
      <div class="button-group">
        <ActionButton tag="a" :href="manualPdf" :download="`${manualTitle}.pdf`">下载 PDF</ActionButton>
        <ActionButton tag="a" :href="manualZip" :download="`${manualTitle}.zip`">下载源文件（ZIP）</ActionButton>
      </div>
    </header>
    <div class="manual-layout">
      <nav class="manual-contents" aria-label="手册目录">
        <h2>目录</h2>
        <ul>
          <li v-for="section in manualContents" :key="section[1]">
            <button
              type="button"
              class="manual-section"
              :class="{ 'chapter-title': section[0] === 1 }"
              :style="{ '--manual-depth': section[0] - 1 }"
              :aria-current="section === activeSection ? 'location' : undefined"
              :disabled="state !== 'ready'"
              @click="openSection(section)"
            >
              {{ section[1] }}
            </button>
          </li>
        </ul>
      </nav>
      <section class="manual-reading" aria-label="手册正文">
        <div class="manual-reading-toolbar">
          <span v-if="pageCount">第 {{ currentPage }} / {{ pageCount }} 页</span>
        </div>
        <div class="manual-reading-frame" :aria-busy="state === 'loading'">
          <div ref="viewerContainer" class="manual-pdf-scroll" tabindex="0" role="region" aria-label="PDF 正文"></div>
          <div v-if="state === 'loading'" class="manual-reader-status" role="status">正在加载使用手册…</div>
          <div v-else-if="state === 'error'" class="manual-reader-status" role="alert">
            <p>手册加载失败，请重试或下载 PDF。</p>
            <ActionButton @click="loadManual">重新加载</ActionButton>
          </div>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped lang="scss" src="./UserManualPage.scss"></style>
