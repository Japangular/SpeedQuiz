# Start the parser for local development and debugging.
# Run this file with IntelliJ's Debug button (not uvicorn --reload).
import uvicorn

from mecab_service import app

if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)