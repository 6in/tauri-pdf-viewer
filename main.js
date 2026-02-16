const { invoke } = window.__TAURI__.tauri;
const { open } = window.__TAURI__.dialog;

class PDFViewer {
    constructor() {
        this.currentPage = 0;
        this.totalPages = 0;
        this.zoomLevel = 1.0;
        this.pdfPath = null;
        this.canvas = document.getElementById('pdf-canvas');
        this.ctx = this.canvas.getContext('2d');

        this.initEventListeners();
    }

    initEventListeners() {
        // ファイル選択
        document.getElementById('open-btn').addEventListener('click', () => this.openFile());

        // ページ送り
        document.getElementById('prev-page').addEventListener('click', () => this.previousPage());
        document.getElementById('next-page').addEventListener('click', () => this.nextPage());

        // ズーム
        document.getElementById('zoom-in').addEventListener('click', () => this.zoomIn());
        document.getElementById('zoom-out').addEventListener('click', () => this.zoomOut());
        document.getElementById('fit-height').addEventListener('click', () => this.fitToHeight());

        // キーボードショートカット
        document.addEventListener('keydown', (e) => this.handleKeyPress(e));
    }

    async openFile() {
        console.log('openFile called');
        console.log('window.__TAURI__:', window.__TAURI__);
        console.log('dialog:', window.__TAURI__?.dialog);

        try {
            if (!window.__TAURI__ || !window.__TAURI__.dialog) {
                throw new Error('Tauri dialog API not available');
            }

            console.log('Calling open dialog...');
            const selected = await open({
                filters: [{
                    name: 'PDF',
                    extensions: ['pdf']
                }],
                multiple: false
            });

            console.log('Selected file:', selected);

            if (selected) {
                await this.loadPDF(selected);
            }
        } catch (error) {
            console.error('File selection error:', error);
            this.showError('ファイル選択エラー: ' + error);
        }
    }

    async loadPDF(path) {
        this.showLoading(true);
        this.hideError();

        try {
            this.pdfPath = path;
            this.totalPages = await invoke('load_pdf', { path });
            this.currentPage = 0;

            await this.renderCurrentPage();
            this.updatePageInfo();
            this.updateButtons();
        } catch (error) {
            this.showError('PDF読み込みエラー: ' + error);
        } finally {
            this.showLoading(false);
        }
    }

    async renderCurrentPage() {
        if (!this.pdfPath) return;

        this.showLoading(true);

        try {
            // 現在の表示幅に基づいてリクエストする解像度を決定
            // 高解像度ディスプレイ（Retinaなど）のために window.devicePixelRatio を考慮しても良いが
            // パフォーマンス優先で少し抑えめに設定
            const containerWidth = document.getElementById('viewer-container').clientWidth;
            // ズームレベルを考慮したピクセル幅を計算（最低800pxは確保）
            const requestWidth = Math.max(800, Math.round(containerWidth * this.zoomLevel));

            console.log(`Rendering page ${this.currentPage} with width ${requestWidth}px`);

            // ページをレンダリング
            const imageData = await invoke('render_page', {
                pageNum: this.currentPage,
                width: requestWidth
            });

            // 画像を読み込み
            const img = new Image();
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
                img.src = imageData;
            });

            // Canvasに描画
            // 画像自体がすでにズームレベルに応じたサイズになっているので
            // そのままCanvasサイズとして使用
            this.canvas.width = img.width;
            this.canvas.height = img.height;

            this.ctx.drawImage(img, 0, 0);

        } catch (error) {
            this.showError('ページレンダリングエラー: ' + error);
        } finally {
            this.showLoading(false);
        }
    }

    async nextPage() {
        if (this.currentPage < this.totalPages - 1) {
            this.currentPage++;
            await this.renderCurrentPage();
            this.updatePageInfo();
            this.updateButtons();
        }
    }

    async previousPage() {
        if (this.currentPage > 0) {
            this.currentPage--;
            await this.renderCurrentPage();
            this.updatePageInfo();
            this.updateButtons();
        }
    }

    async zoomIn() {
        // 1%刻みに変更
        this.zoomLevel = Math.min(this.zoomLevel + 0.01, 5.0);
        await this.renderCurrentPage();
        this.updateZoomLevel();
    }

    async zoomOut() {
        // 1%刻みに変更
        this.zoomLevel = Math.max(this.zoomLevel - 0.01, 0.1);
        await this.renderCurrentPage();
        this.updateZoomLevel();
    }

    async fitToHeight() {
        if (!this.pdfPath) return;

        try {
            this.showLoading(true);

            // 現在のページの基本サイズを取得
            const pageInfo = await invoke('get_page_info', { pageNum: this.currentPage });

            const container = document.getElementById('viewer-container');
            // パディング分（上下20pxずつ＝40px）を引く
            const containerHeight = container.clientHeight - 40;

            // 高さに合わせたズーム率を計算
            if (pageInfo.height > 0) {
                this.zoomLevel = containerHeight / pageInfo.height;
            }

            await this.renderCurrentPage();
            this.updateZoomLevel();
        } catch (error) {
            this.showError('高さ合わせエラー: ' + error);
        } finally {
            this.showLoading(false);
        }
    }

    handleKeyPress(e) {
        if (e.key === 'ArrowRight') {
            this.nextPage();
        } else if (e.key === 'ArrowLeft') {
            this.previousPage();
        } else if (e.key === '+' || e.key === '=') {
            this.zoomIn();
        } else if (e.key === '-') {
            this.zoomOut();
        } else if (e.key === '0') {
            this.fitToHeight();
        }
    }

    updatePageInfo() {
        const info = document.getElementById('page-info');
        info.textContent = `${this.currentPage + 1} / ${this.totalPages}`;
    }

    updateButtons() {
        document.getElementById('prev-page').disabled = this.currentPage === 0;
        document.getElementById('next-page').disabled = this.currentPage === this.totalPages - 1;
    }

    updateZoomLevel() {
        const level = document.getElementById('zoom-level');
        level.textContent = `${Math.round(this.zoomLevel * 100)}%`;
    }

    showLoading(show) {
        const loading = document.getElementById('loading');
        if (show) {
            loading.classList.remove('hidden');
        } else {
            loading.classList.add('hidden');
        }
    }

    showError(message) {
        const error = document.getElementById('error');
        error.textContent = message;
        error.classList.remove('hidden');
    }

    hideError() {
        const error = document.getElementById('error');
        error.classList.add('hidden');
    }
}

// アプリケーション起動
document.addEventListener('DOMContentLoaded', () => {
    new PDFViewer();
});
