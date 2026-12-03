"""Start the backend:  python app.py"""
from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

from pswc.config import MAX_UPLOAD_BYTES
from pswc.routes import bp
from pswc.store import NotFound

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_BYTES
try:                                   # needed when the web page is hosted on another address
    from flask_cors import CORS
    CORS(app)
except ImportError:
    pass
app.register_blueprint(bp)


@app.errorhandler(Exception)
def fail(e):
    """Every error goes back to the page as JSON {error}, so it can show the message."""
    if isinstance(e, HTTPException):          # e.g. 413 upload too large, 404 unknown address
        return jsonify(error=e.description), e.code
    if isinstance(e, NotFound):
        return jsonify(error=e.args[0]), 404
    return jsonify(error=str(e)), 400


if __name__ == "__main__":                      # local use only (the server uses gunicorn)
    app.run(port=5000, debug=False, use_reloader=True)   # restarts itself when a backend file changes
