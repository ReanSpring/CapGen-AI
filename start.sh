#!/bin/bash

# Clear screen
clear

echo "=========================================================="
echo "         CapGen AI - Local Caption Generator              "
echo "=========================================================="
echo ""

# Get current script directory
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

# Ensure Homebrew env is loaded if it exists (for macOS custom terminals)
if [ -f "/opt/homebrew/bin/brew" ]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
elif [ -f "/usr/local/bin/brew" ]; then
    eval "$(/usr/local/bin/brew shellenv)"
fi

# Function to install Homebrew
install_homebrew() {
    echo "Homebrew is missing. Installing Homebrew..."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    
    # Load Homebrew to current shell path
    if [ -d "/opt/homebrew/bin" ]; then
        eval "$(/opt/homebrew/bin/brew shellenv)"
    else
        eval "$(/usr/local/bin/brew shellenv)"
    fi
}

# 1. Check & Install Python 3
echo "Checking Python 3 installation..."
if ! command -v python3 &> /dev/null; then
    echo "Python 3 is NOT installed. Attempting installation..."
    if ! command -v brew &> /dev/null; then
        install_homebrew
    fi
    echo "Installing Python 3 via Homebrew..."
    brew install python
else
    echo "✓ Python 3 is installed: $(python3 --version)"
fi

# 2. Check & Install Node.js & NPM
echo "Checking Node.js & NPM installation..."
if ! command -v npm &> /dev/null || ! command -v node &> /dev/null; then
    echo "Node.js/NPM is NOT installed. Attempting installation..."
    if ! command -v brew &> /dev/null; then
        install_homebrew
    fi
    echo "Installing Node.js via Homebrew..."
    brew install node
else
    echo "✓ Node.js & NPM are installed: Node $(node -v) / NPM $(npm -v)"
fi

# 3. Create macOS Desktop Shortcut (.command file)
DESKTOP_SHORTCUT="$HOME/Desktop/CapGenAI.command"
if [ ! -f "$DESKTOP_SHORTCUT" ]; then
    echo "Creating double-clickable launcher on your Desktop..."
    cat << EOF > "$DESKTOP_SHORTCUT"
#!/bin/bash
# CapGen AI Desktop Launcher
clear
echo "Starting CapGen AI..."
cd "$DIR"
./start.sh
EOF
    chmod +x "$DESKTOP_SHORTCUT"
    echo "✓ Created Desktop Shortcut: $DESKTOP_SHORTCUT"
else
    echo "✓ Desktop Shortcut already exists."
fi

# 4. Activate virtual environment
echo ""
echo "[1/3] Setting up Python virtual environment..."
if [ ! -d "backend/.venv" ]; then
    echo "Virtual environment not found. Creating it..."
    python3 -m venv backend/.venv
fi
source backend/.venv/bin/activate

# Install requirements if not already satisfied
echo "Checking Python package dependencies..."
pip install --upgrade pip &> /dev/null
pip install -r backend/requirements.txt &> /dev/null

# 5. Build frontend assets
echo "[2/3] Building React frontend static assets..."
cd frontend
npm install &> /dev/null
npm run build
cd ..

# 6. Start Python backend server
echo ""
echo "[3/3] Starting backend server at http://127.0.0.1:8000..."
echo "      Keep this terminal open while using the application."
echo "      Press Ctrl+C to stop."
echo ""

python3 backend/server.py
