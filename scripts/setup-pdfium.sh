#!/bin/bash

# Configuration
PDFIUM_VERSION="chromium/7678"
BASE_URL="https://github.com/bblanchon/pdfium-binaries/releases/download/${PDFIUM_VERSION}"
TargetDir="src-tauri"

# Detect OS and Architecture
OS="$(uname -s)"
ARCH="$(uname -m)"

case "$OS" in
    Darwin)
        PLATFORM="mac"
        LIB_NAME="libpdfium.dylib"
        ;;
    Linux)
        PLATFORM="linux"
        LIB_NAME="libpdfium.so"
        ;;
    CYGWIN*|MINGW*|MSYS*)
        PLATFORM="win"
        LIB_NAME="pdfium.dll"
        ;;
    *)
        echo "Unsupported OS: $OS"
        exit 1
        ;;
esac

case "$ARCH" in
    arm64|aarch64)
        if [ "$PLATFORM" == "mac" ]; then
            ARCH_SUFFIX="arm64"
        else
            ARCH_SUFFIX="arm64"
        fi
        ;;
    x86_64|amd64)
        ARCH_SUFFIX="x64"
        ;;
    *)
        echo "Unsupported Architecture: $ARCH"
        exit 1
        ;;
esac

FILE_NAME="pdfium-${PLATFORM}-${ARCH_SUFFIX}.tgz"
DOWNLOAD_URL="${BASE_URL}/${FILE_NAME}"

echo "Detected Platform: $PLATFORM ($ARCH_SUFFIX)"
echo "Downloading PDFium from: $DOWNLOAD_URL"

# Download and Extract
TEMP_DIR=$(mktemp -d)
curl -L -o "${TEMP_DIR}/${FILE_NAME}" "$DOWNLOAD_URL"

if [ $? -ne 0 ]; then
    echo "Download failed!"
    rm -rf "$TEMP_DIR"
    exit 1
fi

tar -xzf "${TEMP_DIR}/${FILE_NAME}" -C "$TEMP_DIR"

# Copy Library
echo "Installing library to ${TargetDir}..."
if [ "$PLATFORM" == "win" ]; then
    cp "${TEMP_DIR}/bin/${LIB_NAME}" "${TargetDir}/"
else
    cp "${TEMP_DIR}/lib/${LIB_NAME}" "${TargetDir}/"
fi

# Clean up
rm -rf "$TEMP_DIR"

echo "PDFium library installed successfully!"
