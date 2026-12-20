
var assert = require('assert')
var express = require('..')
var request = require('supertest')
var utils = require('./support/utils')

describe('app', function(){
  it('should inherit from event emitter', function(done){
    var app = express();
    app.on('foo', done);
    app.emit('foo');
  })

  it('should be callable', function(){
    var app = express();
    assert.equal(typeof app, 'function');
  })

  it('should 404 without routes', function(done){
    request(express())
    .get('/')
    .expect(404, done);
  })

  it('should preserve Content-Range on 416 errors', function(done){
    var app = express();

    app.use(function(req, res, next){
      var err = new Error('Range Not Satisfiable');
      err.statusCode = 416;
      err.headers = { 'X-Range-Error': '1' };
      res.setHeader('Content-Range', 'bytes */9');
      next(err);
    });

    request(app)
    .get('/')
    .expect('Content-Range', 'bytes */9')
    .expect('X-Range-Error', '1')
    .expect(416, done);
  })

  it('should respect Content-Range from 416 error headers', function(done){
    var app = express();

    app.use(function(req, res, next){
      var err = new Error('Range Not Satisfiable');
      err.status = 416;
      err.headers = { 'content-range': 'bytes */42' };
      res.setHeader('Content-Range', 'bytes */9');
      next(err);
    });

    request(app)
    .get('/')
    .expect('Content-Range', 'bytes */42')
    .expect(416, done);
  })

  it('should remove Content-Range on non-416 errors', function(done){
    var app = express();

    app.use(function(req, res, next){
      res.setHeader('Content-Range', 'bytes 0-3/9');
      next(new Error('boom'));
    });

    request(app)
    .get('/')
    .expect(utils.shouldNotHaveHeader('Content-Range'))
    .expect(500, done);
  })
})

describe('app.parent', function(){
  it('should return the parent when mounted', function(){
    var app = express()
      , blog = express()
      , blogAdmin = express();

    app.use('/blog', blog);
    blog.use('/admin', blogAdmin);

    assert(!app.parent, 'app.parent');
    blog.parent.should.equal(app);
    blogAdmin.parent.should.equal(blog);
  })
})

describe('app.mountpath', function(){
  it('should return the mounted path', function(){
    var admin = express();
    var app = express();
    var blog = express();
    var fallback = express();

    app.use('/blog', blog);
    app.use(fallback);
    blog.use('/admin', admin);

    admin.mountpath.should.equal('/admin');
    app.mountpath.should.equal('/');
    blog.mountpath.should.equal('/blog');
    fallback.mountpath.should.equal('/');
  })
})

describe('app.router', function(){
  it('should throw with notice', function(done){
    var app = express()

    try {
      app.router;
    } catch(err) {
      done();
    }
  })
})

describe('app.path()', function(){
  it('should return the canonical', function(){
    var app = express()
      , blog = express()
      , blogAdmin = express();

    app.use('/blog', blog);
    blog.use('/admin', blogAdmin);

    app.path().should.equal('');
    blog.path().should.equal('/blog');
    blogAdmin.path().should.equal('/blog/admin');
  })
})

describe('in development', function(){
  it('should disable "view cache"', function(){
    process.env.NODE_ENV = 'development';
    var app = express();
    app.enabled('view cache').should.be.false()
    process.env.NODE_ENV = 'test';
  })
})

describe('in production', function(){
  it('should enable "view cache"', function(){
    process.env.NODE_ENV = 'production';
    var app = express();
    app.enabled('view cache').should.be.true()
    process.env.NODE_ENV = 'test';
  })
})

describe('without NODE_ENV', function(){
  it('should default to development', function(){
    process.env.NODE_ENV = '';
    var app = express();
    app.get('env').should.equal('development');
    process.env.NODE_ENV = 'test';
  })
})
