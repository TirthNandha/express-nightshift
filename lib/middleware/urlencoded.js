/*!
 * express
 * Copyright(c) 2009-2013 TJ Holowaychuk
 * Copyright(c) 2013 Roman Shtylman
 * Copyright(c) 2014-2015 Douglas Christopher Wilson
 * MIT Licensed
 */

'use strict';

/**
 * Module dependencies.
 * @private
 */

var bodyParser = require('body-parser');
var contentType = require('content-type');
var debug = require('debug')('express:urlencoded');
var deprecate = require('depd')('body-parser');
var qs = require('qs');
var typeis = require('type-is');

/**
 * Module exports.
 */

module.exports = urlencoded;

/**
 * Create a middleware to parse urlencoded bodies.
 *
 * @param {object} [options]
 * @return {function}
 * @public
 */

function urlencoded (options) {
  var opts = options || {};

  // delegate simple mode directly to body-parser
  if (opts.extended === false) {
    return bodyParser.urlencoded(options);
  }

  // notice because option default will flip in next major
  if (opts.extended === undefined) {
    deprecate('undefined extended: provide extended option');
  }

  var inflate = opts.inflate !== false;
  var limit = opts.limit;
  var type = opts.type || 'application/x-www-form-urlencoded';
  var verify = opts.verify || false;

  // reuse body-parser text reader for streaming, inflation, limits, and verify
  var readText = bodyParser.text({
    defaultCharset: 'utf-8',
    inflate: inflate,
    limit: limit,
    type: alwaysParse,
    verify: verify
  });

  // create the extended query parser compatible with qs >= 6.14.2
  var queryparse = extendedparser(opts);

  // create the appropriate type checking function
  var shouldParse = typeof type !== 'function'
    ? typeChecker(type)
    : type;

  return function urlencodedParser (req, res, next) {
    if (req._body) {
      debug('body already parsed');
      next();
      return;
    }

    req.body = req.body || {};

    // skip requests without bodies
    if (!typeis.hasBody(req)) {
      debug('skip empty body');
      next();
      return;
    }

    debug('content-type %j', req.headers['content-type']);

    // determine if request should be parsed
    if (!shouldParse(req)) {
      debug('skip parsing');
      next();
      return;
    }

    // assert charset
    var charset = getCharset(req) || 'utf-8';
    if (charset !== 'utf-8') {
      debug('invalid charset');
      next(createError(415, 'unsupported charset "' + charset.toUpperCase() + '"', {
        charset: charset,
        type: 'charset.unsupported'
      }));
      return;
    }

    var prevBody = req.body;

    readText(req, res, function (err) {
      if (err) {
        next(err);
        return;
      }

      var str = req.body;

      try {
        req.body = str.length
          ? queryparse(str)
          : {};
      } catch (parseErr) {
        req.body = prevBody;

        if (!parseErr.status) {
          parseErr.expose = true;
          parseErr.status = 400;
          parseErr.statusCode = 400;
        }

        parseErr.body = str;

        if (!parseErr.type) {
          parseErr.type = 'entity.parse.failed';
        }

        next(parseErr);
        return;
      }

      next();
    });
  };
}

/**
 * Always return true for type checking in delegated reader.
 * @private
 */

function alwaysParse () {
  return true;
}

/**
 * Create an HTTP error with status and optional properties.
 *
 * @param {number} status
 * @param {string} message
 * @param {object} [props]
 * @return {Error}
 * @private
 */

function createError (status, message, props) {
  var err = new Error(message);
  err.expose = status < 500;
  err.status = status;
  err.statusCode = status;

  if (props) {
    for (var key in props) {
      err[key] = props[key];
    }
  }

  return err;
}

/**
 * Get the extended query parser.
 *
 * @param {object} options
 * @private
 */

function extendedparser (options) {
  var parameterLimit = options.parameterLimit !== undefined
    ? options.parameterLimit
    : 1000;

  if (isNaN(parameterLimit) || parameterLimit < 1) {
    throw new TypeError('option parameterLimit must be a positive number');
  }

  if (isFinite(parameterLimit)) {
    parameterLimit = parameterLimit | 0;
  }

  return function queryparse (body) {
    var paramCount = parameterCount(body, parameterLimit);

    if (paramCount === undefined) {
      debug('too many parameters');
      throw createError(413, 'too many parameters', {
        type: 'parameters.too.many'
      });
    }

    // qs >= 6.14.2 enforces arrayLimit as maximum element count (index < arrayLimit),
    // while parameterCount counts '&' delimiters (total parameters - 1).
    var arrayLimit = Math.max(100, paramCount + 1);

    debug('parse extended urlencoding');
    return qs.parse(body, {
      allowPrototypes: true,
      arrayLimit: arrayLimit,
      depth: Infinity,
      parameterLimit: parameterLimit
    });
  };
}

/**
 * Get the charset of a request.
 *
 * @param {object} req
 * @private
 */

function getCharset (req) {
  try {
    return (contentType.parse(req).parameters.charset || '').toLowerCase();
  } catch (e) {
    return undefined;
  }
}

/**
 * Count the number of parameter delimiters, stopping once limit reached.
 *
 * @param {string} body
 * @param {number} limit
 * @private
 */

function parameterCount (body, limit) {
  var count = 0;
  var index = 0;

  while ((index = body.indexOf('&', index)) !== -1) {
    count++;
    index++;

    if (count === limit) {
      return undefined;
    }
  }

  return count;
}

/**
 * Get the simple type checker.
 *
 * @param {string|string[]} type
 * @return {function}
 * @private
 */

function typeChecker (type) {
  return function checkType (req) {
    return Boolean(typeis(req, type));
  };
}
